import { MongoClient } from "mongodb";
import { app } from "./app.js";
let collection;
if (process.env.MONGODB_URI) {
  const client = new MongoClient(process.env.MONGODB_URI, {
    serverSelectionTimeoutMS: 10000,
  });
  try {
    await client.connect();
    collection = client.db().collection("boards");
    await collection.createIndex({ owner: 1, id: 1 }, { unique: true });
  } catch {
    console.error(
      "Cannot connect to MongoDB or create the boards index. Check MONGODB_URI and network access.",
    );
    process.exit(1);
  }
}
const port = Number(process.env.PORT || 4000);
app(collection).listen(port, "0.0.0.0", () =>
  console.log(
    "WritePad API on port",
    port,
    collection ? "with MongoDB" : "in device-only mode",
  ),
);
