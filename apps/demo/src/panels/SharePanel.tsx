import { Share } from "@awakened-fun/widget"

import { Choice } from "../controls/Choice.tsx"
import { Hint } from "../controls/Field.tsx"
import { File } from "../controls/File.tsx"
import { Group } from "../controls/Group.tsx"
import { LongText } from "../controls/LongText.tsx"
import { Text } from "../controls/Text.tsx"
import { Toggle } from "../controls/Toggle.tsx"
import { useSettings } from "../playground/useSettings.ts"

const labels = {
  x: "Post on X",
  copy: "Copy the picture",
  save: "Save the picture",
  link: "Copy the link",
  more: "The device's own menu"
} satisfies Record<Share.Way, string>

/** What is set shows, and an empty text goes back to the default. A single space leaves it out. */
const templateOf = (value: string) => value === "" ? undefined : value.trim() === "" ? null : value

export const SharePanel = () => {
  const [settings, change] = useSettings("share")
  const { hashtags = [], isOn = true, link, picture = {}, post = "", via = null, ways = Share.ways } = settings
  const changePicture = (over: Share.Picture) => change({ picture: { ...picture, ...over } })
  const written = (value: string | null | undefined) => value === null ? " " : value ?? ""

  return (
    <>
      <Hint>
        Wake one, then press the share button beside “Done”. Texts take {"{{name}}"}, {"{{nft}}"}, {"{{collection}}"},
        {" {{agent}}"} and more, with{" "}
        {"{{#if name}}…{{else}}…{{/if}}"}. Empty is the default, and a space leaves a text out.
      </Hint>
      <Toggle label="Share button" value={isOn} onChange={(value) => change({ isOn: value })} />
      <Group title="Post on X">
        <LongText
          label="Text"
          value={typeof post === "string" ? post : post.join("\n")}
          placeholder="{{#if name}}Say hi to {{name}}.{{else}}My {{nft}} woke up.{{/if}}"
          onChange={(value) => change({ post: value === "" ? undefined : value })}
        />
        <Text
          label="Link"
          hint="X shows a preview of this page."
          value={written(link)}
          placeholder="{{page}}"
          onChange={(value) => change({ link: templateOf(value) })}
        />
        <Text
          label="Account it names"
          value={via ?? ""}
          placeholder="@yourproject"
          onChange={(value) => change({ via: value === "" ? undefined : value })}
        />
        <Text
          label="Hashtags"
          value={hashtags.join(" ")}
          placeholder="With a space between them"
          onChange={(value) => change({ hashtags: value === "" ? undefined : value.split(" ") })}
        />
      </Group>
      <Group title="Picture">
        <Choice
          label="Shape"
          of={Share.shapes}
          value={picture.shape ?? "wide"}
          onChange={(shape) => changePicture({ shape })}
        />
        <Choice
          label="Behind the card"
          of={Share.backgrounds}
          value={picture.background ?? "print"}
          labelOf={(value) => ({ print: "The pack", light: "Its light" })[value]}
          onChange={(background) => changePicture({ background })}
        />
        <File
          label="Your own picture behind it"
          value={picture.image ?? null}
          onChange={(image) => changePicture({ image })}
        />
        <Text
          label="Title"
          value={written(picture.title)}
          placeholder="{{title}} is awake."
          onChange={(value) => changePicture({ title: templateOf(value) })}
        />
        <Text
          label="Line under it"
          value={written(picture.text)}
          placeholder="{{address}}"
          onChange={(value) => changePicture({ text: templateOf(value) })}
        />
        <Text
          label="Small line"
          value={written(picture.footer)}
          placeholder="Agent #{{agent}} on {{chain}}"
          onChange={(value) => changePicture({ footer: templateOf(value) })}
        />
      </Group>
      <Group title="Ways to share">
        {Share.ways.map((way) => (
          <Toggle
            key={way}
            label={labels[way]}
            value={ways.includes(way)}
            onChange={(isWanted) =>
              change({ ways: Share.ways.filter((each) => each === way ? isWanted : ways.includes(each)) })}
          />
        ))}
      </Group>
    </>
  )
}
