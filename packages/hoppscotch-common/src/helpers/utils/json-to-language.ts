import { InterfaceLanguage } from "./interfaceLanguages"

async function jsonToLanguage(
  targetLanguage: InterfaceLanguage,
  jsonString: string
) {
  // Loaded on demand: the type-generation library is large and only needed
  // when the user explicitly generates types from a response body.
  const { quicktype, InputData, jsonInputForTargetLanguage } = await import(
    "quicktype-core"
  )

  const jsonInput = jsonInputForTargetLanguage(targetLanguage)

  await jsonInput.addSource({
    name: "JSONSchema",
    samples: [jsonString],
  })

  const inputData = new InputData()
  inputData.addInput(jsonInput)

  return await quicktype({
    inputData,
    lang: targetLanguage,
    rendererOptions: {
      "just-types": true,
    },
  })
}

export default jsonToLanguage
