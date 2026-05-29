const { GoogleGenAI, Type } = require('@google/genai');
require('dotenv').config();

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

async function test(modelName) {
  try {
    console.log(`Testing model: ${modelName}`);
    const response = await ai.models.generateContent({
      model: modelName,
      contents: "Say 'Hello World' in JSON format { message: 'Hello World' }",
      config: {
        responseMimeType: 'application/json',
      }
    });
    console.log(`Success with ${modelName}:`, response.text);
  } catch (error) {
    console.error(`Error with ${modelName}:`, error.status, error.message);
  }
}

async function run() {
  await test('gemini-flash-latest');
}
run();
