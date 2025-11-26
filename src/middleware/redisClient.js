// // redisClient.js
// import { createClient } from "redis";

// if (!process.env.REDIS_URL) {
//   throw new Error("REDIS_URL is not set in environment variables");
// }

// const redisClient = createClient({ url: process.env.REDIS_URL });

// redisClient.on("error", (err) => console.error("Redis Client Error:", err));

// export const connectRedis = async () => {
//   if (!redisClient.isOpen) {
//     await redisClient.connect();
//     console.log("✅ Redis connected");
//   }
// };

// export default redisClient;
