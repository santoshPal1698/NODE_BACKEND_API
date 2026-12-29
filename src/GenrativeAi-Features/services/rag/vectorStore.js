const { MongoClient } = require("mongodb");
const { GoogleGenerativeAIEmbeddings } = require("@langchain/google-genai");
const { MongoDBAtlasVectorSearch } = require("@langchain/mongodb");

const DB_NAME = process.env.MONGO_DB_NAME || "portfolio";
const COLLECTION_NAME = "resume_embeddings";
const INDEX_NAME = "resume_vector_index";

// Must match numDimensions in the Atlas index
const EMBEDDING_DIMS = 768;

let clientPromise = null;
let storePromise = null;

const getEmbeddings = () =>
  new GoogleGenerativeAIEmbeddings({
    apiKey: process.env.CHAT_API_KEY,
    model: "gemini-embedding-001",
    outputDimensionality: EMBEDDING_DIMS,
  });

const getClient = () => {
  if (!clientPromise) {
    const client = new MongoClient(process.env.LIVEDB);
    clientPromise = client.connect().then(() => client);
    clientPromise.catch(() => (clientPromise = null));
  }
  return clientPromise;
};

const getCollection = async () => {
  const client = await getClient();
  return client.db(DB_NAME).collection(COLLECTION_NAME);
};

const getVectorStore = async () => {
  if (!storePromise) {
    storePromise = getCollection()
      .then(
        (collection) =>
          new MongoDBAtlasVectorSearch(getEmbeddings(), {
            collection,
            indexName: INDEX_NAME,
            textKey: "text",
            embeddingKey: "embedding",
          })
      )
      .catch((err) => {
        storePromise = null; // allow retry on next request
        throw err;
      });
  }
  return storePromise;
};

module.exports = { getVectorStore, getCollection, getEmbeddings, COLLECTION_NAME, INDEX_NAME };