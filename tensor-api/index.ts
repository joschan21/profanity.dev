import * as tf from '@tensorflow/tfjs-node'
import fs from 'fs'
import csv from 'csv-parser'
import { Transform } from 'stream'
import OpenAI from 'openai'

const openai = new OpenAI({
  apiKey: process.env.OPENAI_KEY,
})

interface Row {
  embedding: string
  rating: string
}

function createLineRangeStream(startLine: number, endLine: number) {
  let currentLine = 0
  return new Transform({
    objectMode: true,
    transform(chunk, _, callback) {
      if (currentLine >= startLine && currentLine < endLine) {
        this.push(chunk)
      }
      currentLine++
      if (currentLine >= endLine) {
        this.push(null)
      }
      callback()
    },
  })
}

async function parseCSV(
  filePath: string,
  startLine: number,
  endLine: number
): Promise<Row[]> {
  return new Promise((resolve, reject) => {
    const rows: Row[] = []
    const fileStream = fs.createReadStream(filePath)
    const rangeStream = createLineRangeStream(startLine, endLine)

    fileStream
      .pipe(csv({ separator: '|' }))
      .pipe(rangeStream)
      .on('data', (row: Row) => rows.push(row))
      .on('error', (error) => reject(error))
      .on('end', () => {
        fileStream.destroy() // Stop reading the rest of the file
        resolve(rows)
      })
  })
}

class AI {
  compile() {
    const model = tf.sequential()

    // Hidden layer with ReLU activation
    model.add(
      tf.layers.dense({
        units: 64,
        activation: 'relu',
        inputShape:,
      })
    )

    // Dropout helps prevent overfitting on embeddings
    model.add(tf.layers.dropout({ rate: 0.2 }))

    // Output layer
    model.add(
      tf.layers.dense({
        units: 1,
        activation: 'sigmoid',
      })
    )

    model.compile({
      loss: 'binaryCrossentropy',
      optimizer: 'adam',
      metrics: ['accuracy'],
    })

    return model
  }

  async run() {
    const model = this.compile()
    const data = await parseCSV('prepared_dataset.csv', 0, 45000)

    const xsConverted = data.map((row) => JSON.parse(row.embedding) as number[])
    const ysConverted = data.map((row) => [Number(row.rating)])

    const xs = tf.tensor2d(xsConverted)
    const ys = tf.tensor2d(ysConverted)

    await model.fit(xs, ys, {
      epochs: 20, // Adam converges much faster than SGD
      batchSize: 64,
      validationSplit: 0.2,
      shuffle: true,
    })

    // Free training tensors from memory
    xs.dispose()
    ys.dispose()

    const testText = 'hello world' // no flagging expected
    const stuff = await openai.embeddings.create({
      input: testText,
      model: 'text-embedding-3-small',
    })

    const vector = stuff.data[0].embedding

    tf.tidy(() => {
      const example = tf.tensor2d([vector])
      const prediction = model.predict(example) as tf.Tensor
      prediction.print()
    })

    await model.save('file://./profanity-model')
  }
}

const ai = new AI()
ai.run()
