import mongoose from "mongoose";
import dotenv from "dotenv";
dotenv.config();

export const dbConnection = async () => {
  try {
    const mongoURI = process.env.MONGO_URI;

    if (!mongoURI) {
      process.exit(1);
    }

    await mongoose.connect(mongoURI, {
      dbName: "dynamic_form_builder",
      readConcern: { level: "snapshot" },
      writeConcern: { w: "majority" },
      serverSelectionTimeoutMS: 10000,
    });
  } catch (err) {
    process.exit(1);
  }
};
