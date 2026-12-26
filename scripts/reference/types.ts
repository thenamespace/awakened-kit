import { Array as Arr } from "effect"
import { parseAst } from "rolldown/parseAst"

type Program = ReturnType<typeof parseAst>
type Statement = Program["body"][number]
type Declaration = NonNullable<Extract<Statement, { type: "ExportNamedDeclaration" }>["declaration"]>
type TypeNode = Extract<Declaration, { type: "TSTypeAliasDeclaration" }>["typeAnnotation"]
type TypeArguments = Extract<TypeNode, { type: "TSTypeReference" }>["typeArguments"]
type Member = Extract<TypeNode, { type: "TSTypeLiteral" }>["members"][number]

/** One field of an object type. */
export interface Field {
  readonly name: string
  readonly type: string
  readonly isOptional: boolean
}

/** A type whose fields another one has too, but for the ones it leaves out. */
export interface Parent {
  /** As the source names it. */
  readonly name: string
  readonly without: ReadonlyArray<string>
  /** Whether the type is one of several alternatives, so its fields need not be there. */
  readonly isAlternative: boolean
}

/** A type a module declares: its fields, when it is an object, and its text. */
export interface TypeShape {
  readonly fields: ReadonlyArray<Field>
  readonly parents: ReadonlyArray<Parent>
  /** Whether it is an object. The text says it all for any other type. */
  readonly isObject: boolean
  readonly text: string
}

const withoutComments = (code: string) => code.replace(/\/\*\*[\s\S]*?\*\/\s*|^\s*\/\/.*\n/gmu, "")

// The members of an object type have no `;` when each is on a line of its own.
const oneLine = (code: string) =>
  withoutComments(code)
    .replace(/(?<=[^\s{(<,|&;])\s*\n\s*(?=[^\s})>|&])/gu, "; ")
    .replace(/\s+/gu, " ").replace(/^\| /u, "").replace(/([(<]) \| /gu, "$1").trim()

const makeReader = (source: string) => {
  const textOf = (node: { readonly start: number; readonly end: number }) => source.slice(node.start, node.end)

  const fieldOf = (member: Member): Array<Field> => {
    if (member.type === "TSMethodSignature") {
      const [head] = textOf(member).split("(", 1)
      const parameters = textOf(member).slice(head?.length ?? 0)

      return [{ name: textOf(member.key), type: oneLine(parameters), isOptional: member.optional }]
    }
    // A computed name is a symbol, which only the types of the SDK read.
    if (member.type !== "TSPropertySignature" || member.computed) return []
    const type = member.typeAnnotation === null ? "unknown" : oneLine(textOf(member.typeAnnotation.typeAnnotation))

    // `readonly fileUrl?: undefined` only says that the field belongs to the other half of a union.
    return type === "undefined"
      ? []
      : [{
        name: textOf(member.key),
        type: member.optional ? type.replace(/ \| undefined$/u, "").replace(/^\((.*)\)$/u, "$1") : type,
        isOptional: member.optional
      }]
  }

  // `Omit<Options, "nft">` has the fields of `Options` but `nft`.
  const parentOf = (name: string, typeArguments: TypeArguments | undefined): Parent => {
    const [type, keys] = typeArguments?.params ?? []
    if (name !== "Omit" || type?.type !== "TSTypeReference" || keys === undefined) {
      return { name, without: [], isAlternative: false }
    }

    return {
      name: textOf(type.typeName),
      without: Arr.fromIterable(textOf(keys).matchAll(/"(\w+)"/gu)).map(([, key = ""]) => key),
      isAlternative: false
    }
  }

  const shapeOf = (node: TypeNode): Omit<TypeShape, "text"> => {
    switch (node.type) {
      case "TSTypeLiteral":
        return { fields: node.members.flatMap(fieldOf), parents: [], isObject: true }
      case "TSTypeReference":
        return { fields: [], parents: [parentOf(textOf(node.typeName), node.typeArguments)], isObject: false }
      case "TSIntersectionType": {
        const parts = node.types.map(shapeOf)

        return {
          fields: parts.flatMap((part) => part.fields),
          parents: parts.flatMap((part) => part.parents),
          isObject: true
        }
      }
      case "TSUnionType": {
        const parts = node.types.map(shapeOf)
        if (!parts.every((part) => part.isObject)) {
          // `Filters | ById` is an object when both are, which only the reader of all modules knows.
          return node.types.every((type) => type.type === "TSTypeReference")
            ? {
              fields: [],
              parents: parts.flatMap((part) => part.parents.map((parent) => ({ ...parent, isAlternative: true }))),
              isObject: false
            }
            : { fields: [], parents: [], isObject: false }
        }
        const fields = parts.flatMap((part) => part.fields)

        return {
          // A field that only some of the alternatives have is optional.
          fields: Arr.dedupeWith(fields, (a, b) => a.name === b.name).map((field) => {
            const same = fields.filter(({ name }) => name === field.name)

            return {
              ...field,
              type: Arr.join(Arr.dedupe(same.map(({ type }) => type)), " | "),
              isOptional: same.length < parts.length || same.some(({ isOptional }) => isOptional)
            }
          }),
          parents: parts.flatMap((part) => part.parents),
          isObject: true
        }
      }
      default:
        return { fields: [], parents: [], isObject: false }
    }
  }

  return { textOf, fieldOf, parentOf, shapeOf }
}

/** The types a module's source declares, by their name in the module, such as `get.Options`. */
export const readTypes = (source: string): ReadonlyMap<string, TypeShape> => {
  const { fieldOf, parentOf, shapeOf, textOf } = makeReader(source)
  const types = new Map<string, TypeShape>()

  const visit = (statements: ReadonlyArray<Statement>, prefix: string) => {
    for (const statement of statements) {
      const declaration = statement.type === "ExportNamedDeclaration" ? statement.declaration : null
      if (declaration === null) continue
      if (declaration.type === "TSModuleDeclaration" && declaration.body?.type === "TSModuleBlock") {
        visit(declaration.body.body as ReadonlyArray<Statement>, `${prefix}${textOf(declaration.id)}.`)
      } else if (declaration.type === "TSInterfaceDeclaration") {
        types.set(`${prefix}${declaration.id.name}`, {
          fields: declaration.body.body.flatMap(fieldOf),
          parents: declaration.extends.map(({ expression, typeArguments }) =>
            parentOf(textOf(expression), typeArguments)
          ),
          isObject: true,
          text: withoutComments(textOf(declaration))
        })
      } else if (declaration.type === "TSTypeAliasDeclaration") {
        types.set(`${prefix}${declaration.id.name}`, {
          ...shapeOf(declaration.typeAnnotation),
          text: withoutComments(textOf(declaration))
        })
      } else if (declaration.type === "ClassDeclaration" && declaration.id !== null) {
        const [fields] = declaration.superTypeArguments?.params ?? []
        if (fields !== undefined) types.set(`${prefix}${declaration.id.name}`, { ...shapeOf(fields), text: "" })
      }
    }
  }
  visit(parseAst(source, { lang: "ts" }).body, "")

  return types
}

/** What a function's signature says. */
export interface Signature {
  readonly parameters: ReadonlyArray<Field>
  readonly returns: string
  /** What it fails with, when its answer says so: the `E` of a `Write<A, E>`, an `Effect<A, E, R>` and others like them. */
  readonly failsWith: string | undefined
}

/** Reads a signature, such as `declare function get(options: Options): string`. It is `undefined` for a constant. */
export const readSignature = (signature: string): Signature | undefined => {
  const [declaration] = parseAst(signature, { lang: "ts" }).body
  if (declaration?.type !== "TSDeclareFunction") return undefined
  const { textOf } = makeReader(signature)
  const answer = declaration.returnType?.typeAnnotation
  const [only, second] = answer?.type === "TSTypeReference" ? answer.typeArguments?.params ?? [] : []
  const failsWith = answer?.type === "TSTypeReference" && textOf(answer.typeName) === "Write.Write.Via" ? only : second

  return {
    parameters: declaration.params.flatMap((parameter) =>
      parameter.type !== "Identifier" ? [] : [{
        name: parameter.name,
        type: parameter.typeAnnotation === null || parameter.typeAnnotation === undefined
          ? "unknown"
          : oneLine(textOf(parameter.typeAnnotation.typeAnnotation)),
        isOptional: /^\w+\?/u.test(textOf(parameter))
      }]
    ),
    returns: answer === undefined ? "void" : oneLine(textOf(answer)),
    failsWith: failsWith === undefined ? undefined : textOf(failsWith)
  }
}
