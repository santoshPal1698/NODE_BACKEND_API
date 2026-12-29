require("dotenv").config();
const path = require("path");
const { PDFLoader } = require("@langchain/community/document_loaders/fs/pdf");
const { RecursiveCharacterTextSplitter } = require("@langchain/textsplitters");
const { MongoDBAtlasVectorSearch } = require("@langchain/mongodb");
const { getCollection, getEmbeddings,getClient, INDEX_NAME} = require("../rag/vectorStore");

const run = async () => {
  const resumePath = path.resolve( __dirname,process.env.RESUME_PATH);

  console.log("Loading PDF:", resumePath);
  const loader = new PDFLoader(resumePath, { splitPages: false });
  const docs = await loader.load();

  const splitter = new RecursiveCharacterTextSplitter({
    chunkSize: 800,
    chunkOverlap: 150,
  });
  const chunks = await splitter.splitDocuments(docs);
  chunks.forEach((c) => (c.metadata = { ...c.metadata, source: "resume" }));
  console.log(`Split into ${chunks.length} chunks`);

  const collection = await getCollection();
  await collection.deleteMany({}); // re-ingest from scratch, no duplicates

  await MongoDBAtlasVectorSearch.fromDocuments(chunks, getEmbeddings(), {
    collection,
    indexName: INDEX_NAME,
    textKey: "text",
    embeddingKey: "embedding",
  });

  console.log("Ingestion complete");
  const client = await getClient();
  await client.close();
  process.exit(0);
};

run().catch((err) => {
  console.error("Ingestion failed:", err);
  process.exit(1);
});