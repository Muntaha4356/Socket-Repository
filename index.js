import * as socketIO from "socket.io";
import http from "http";
import express from "express";
import cors from "cors";
import dotenv from "dotenv";

// 1. Load environment variables immediately at the top
if (process.env.NODE_ENV !== "PRODUCTION") {
  dotenv.config({
    path: "config/.env",
  });
}

const app = express();
const allowedOrigins = [
  "http://localhost:5173",
  "https://multi-vendor-frontend-hazel.vercel.app",
  process.env.CLIENT_URL,
].filter(Boolean).map((origin) => origin.replace(/\/$/, ""));

// 2. Apply middleware right away
app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin.replace(/\/$/, ""))) {
      return callback(null, true);
    }
    return callback(new Error("Not allowed by CORS"));
  },
  credentials: true,
}));
app.use(express.json());

const server = http.createServer(app);

// 3. FIX: Instantiate using 'new socketIO.Server' and add CORS configurations
const io = new socketIO.Server(server, {
  cors: {
    origin: allowedOrigins,
    methods: ["GET", "POST"],
    credentials: true,
  }
});

app.get("/", (req, res) => {
  res.send("Hello world from socket server!");
});

let users = [];

const addUser = (userId, socketId) => { // *
  if (!users.some((user) => user.userId === userId)) {
    users.push({ userId, socketId });
  }
};

const removeUser = (socketId) => {
  users = users.filter((user) => user.socketId !== socketId);
};

// 4. FIX: Corrected spelling from 'reciverId' to 'receiverId'
const getUser = (receiverId) => {
  return users.find((user) => user.userId === receiverId);
};

// Define a message object with a seen property
const createMessage = ({ senderId, receiverId, text, images }) => ({
  senderId,
  receiverId,
  text,
  images,
  seen: false,
});

io.on("connection", (socket) => {
  console.log(`A user connected: ${socket.id}`);

  // Your real-time event listeners (e.g., socket.on("sendMessage")) go here

  socket.on("addUser", (userId) => { // *
    addUser(userId, socket.id);
    io.emit("getUser", users)
  })
  
   // send and get message
  const messages = {}; // Object to track messages sent to each user

  socket.on("sendMessage", ({senderId, receiverId, text, images}) => {
    const message = createMessage({ senderId, receiverId, text, images });

    const user = getUser(receiverId);

    // Store the messages in the `messages` object
    if (!messages[receiverId]) {
      messages[receiverId] = [message];
    } else {
      messages[receiverId].push(message);
    }

    // send the message to the recevier
    io.to(user?.socketId).emit("getMessage", message);
  })


  socket.on("messageSeen", ({ senderId, receiverId, messageId }) => {
    const user = getUser(senderId);

    // update the seen flag for the message
    if (messages[senderId]) {
      const message = messages[senderId].find(
        (message) =>
          message.receiverId === receiverId && message.id === messageId
      );
      if (message) {
        message.seen = true;

        // send a message seen event to the sender
        io.to(user?.socketId).emit("messageSeen", {
          senderId,
          receiverId,
          messageId,
        });
      }
    }
  });


  // update and get last message
  socket.on("updateLastMessage", ({ lastMessage, lastMessagesId }) => {
    io.emit("getLastMessage", {
      lastMessage,
      lastMessagesId,
    });
  });



  socket.on("disconnect", () => {
    console.log(`A user disconnected: ${socket.id}`);
    removeUser(socket.id);
  });
});

server.listen(process.env.PORT || 4000, () => {
  console.log(`Server is running on port ${process.env.PORT || 4000}`);
});
