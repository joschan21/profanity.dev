import { Index } from '@upstash/vector'
import csv from 'csv-parser'
import fs from 'fs'
import 'dotenv/config'

const index = new Index({
  url: process.env.VECTOR_URL!,
  token: process.env.VECTOR_TOKEN!,
})

interface Row {
  text: string
}

const STEP = 30

async function seed() {
  let batch: { id: number; data: string; metadata: { text: string } }[] = []
  let currentId = 0

  const stream = fs.createReadStream('training_data.csv').pipe(csv({ separator: ',' }))

  for await (const row of stream as AsyncIterable<Row>) {
    batch.push({
      id: currentId++,
      data: row.text,
      metadata: { text: row.text },
    })

    if (batch.length === STEP) {
      await index.upsert(batch)
      console.log(`Upserted up to ID ${currentId}`)
      batch = []
    }
  }

  // Upsert any remaining rows in the final partial batch
  if (batch.length > 0) {
    await index.upsert(batch)
    console.log(`Upserted final batch up to ID ${currentId}`)
  }
}

seed().catch(console.error)
