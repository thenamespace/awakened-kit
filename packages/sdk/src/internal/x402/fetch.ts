import * as Effect from "effect/Effect"
import { isHash } from "viem"

import type * as Awakened from "../../Awakened.ts"
import type * as AwakenedError from "../../AwakenedError.ts"
import * as PaymentError from "../../PaymentError.ts"
import type * as X402 from "../../X402.ts"
import { isEndpointUrl } from "../endpoints/endpoints.ts"
import { invalidArgument } from "../errors/invalidArgument.ts"
import { readSettlement } from "./message.ts"
import { prepare, requireAmount, sign } from "./pay.ts"
import { checkPayee, isVerified } from "./payee.ts"

const operation = "X402.fetch"

const failWith = (reason: PaymentError.Reason, context: AwakenedError.Context = {}) =>
  new PaymentError.PaymentError({ reason, operation, ...context })

// Followed, a redirect would hand the payment to whoever the server names.
const isRedirect = ({ status, type }: Response) => type === "opaqueredirect" || (status >= 300 && status < 400)

const settled = Effect.fnUntraced(function*(
  response: Response,
  payment: X402.Payment
): Effect.fn.Return<Omit<X402.Receipt, "payee">, PaymentError.PaymentError> {
  const { chainId, ...fields } = payment
  const { errorReason, success, transaction: hash = "" } = readSettlement(response.headers.get("PAYMENT-RESPONSE")) ??
    {}
  const transaction = isHash(hash) ? hash : null
  if (success === true) return { ...payment, transaction }
  if (isRedirect(response)) {
    return yield* failWith(
      new PaymentError.PaymentUnclear({ ...fields, detail: "the server answered the payment with a redirect" }),
      { chainId }
    )
  }
  if (errorReason === "settlement_pending") {
    return yield* failWith(
      new PaymentError.PaymentUnclear({ ...fields, ...(transaction === null ? {} : { transaction }) }),
      { chainId }
    )
  }
  if (success === false || response.status === 402) {
    return yield* failWith(
      new PaymentError.PaymentRefused({ ...fields, ...(errorReason === undefined ? {} : { errorReason }) }),
      { chainId }
    )
  }

  return { ...payment, transaction }
})

/** @internal */
export const fetch = Effect.fn(operation)(function*(
  awakened: Awakened.Awakened,
  options: X402.fetch.Parameters
): Effect.fn.Return<X402.Paid, X402.fetch.ErrorType> {
  const { account, init, limit, payee = "any", url } = options
  if (!isEndpointUrl(url, true)) return yield* invalidArgument("url", url, "it is no https: URL", { operation })
  if (init?.body instanceof ReadableStream) {
    return yield* invalidArgument("init.body", "a stream", "it is sent twice, and a stream can be read once", {
      operation
    })
  }
  yield* requireAmount("limit", limit, { operation })

  const send = (more: RequestInit) =>
    Effect.tryPromise((signal) => awakened.config.fetch(url, { ...init, ...more, signal }))
  const first = yield* Effect.mapError(
    send({}),
    ({ cause }) => failWith(new PaymentError.RequestFailed({ url, cause }))
  )
  if (first.status !== 402) return { response: first, receipt: null }
  if (first.redirected) {
    return yield* failWith(
      new PaymentError.NoPaymentOption({ options: [], detail: `the request was redirected; ask ${first.url} itself` })
    )
  }
  const required = first.headers.get("PAYMENT-REQUIRED")
  // Frees the connection. What the page says beside the header is for people.
  yield* Effect.promise(async () => first.body?.cancel())
  if (required === null) {
    return yield* failWith(
      new PaymentError.NoPaymentOption({
        options: [],
        detail: "its answer has no PAYMENT-REQUIRED header, or the browser may not read it"
      })
    )
  }

  const prepared = yield* prepare(awakened, { limit, required }, operation)
  const check = checkPayee(awakened, {
    requirements: prepared.choice.requirements,
    url,
    agent: typeof payee === "string" ? undefined : payee
  })
  const pay = Effect.gen(function*() {
    const { header, payment } = yield* sign(prepared, account)
    const headers = new Headers(init?.headers)
    headers.set("PAYMENT-SIGNATURE", header)
    // Sent once: another try would be the same payment, but the server may do its work again.
    const response = yield* Effect.mapError(send({ headers, redirect: "manual" }), ({ cause }) => {
      const { chainId, ...fields } = payment

      return failWith(new PaymentError.PaymentUnclear({ ...fields, cause }), { chainId })
    })

    return { response, receipt: yield* settled(response, payment) }
  })
  if (payee === "any") {
    const [{ receipt, response }, checked] = yield* Effect.all([pay, check], { concurrency: "unbounded" })

    return { response, receipt: { ...receipt, payee: checked } }
  }

  const checked = yield* check
  if (!isVerified(checked)) {
    return yield* failWith(new PaymentError.PayeeNotVerified({ check: checked }), prepared.reader.context)
  }
  const { receipt, response } = yield* pay

  return { response, receipt: { ...receipt, payee: checked } }
})
