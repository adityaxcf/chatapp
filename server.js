const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const mongoose = require("mongoose");
const Message = require("./models/Message");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static("public"));

// MongoDB connection
mongoose.connect("mongodb://127.0.0.1:27017/chatapp")
.then(() => console.log("MongoDB Connected"))
.catch(err => console.log(err));

let users = {};

io.on("connection", (socket) => {
    console.log("User connected");

    socket.on("joinRoom", async ({ username, room }) => {
        socket.join(room);

        users[socket.id] = { username, room };

        // Load old messages
        const messages = await Message.find({ room }).sort({ time: 1 });

        messages.forEach(msg => {
            socket.emit("receiveMessage", {
                user: msg.username,
                text: msg.text
            });
        });

        socket.to(room).emit("receiveMessage", {
            user: "System",
            text: username + " joined the room"
        });

        updateUsers(room);
    });

    socket.on("sendMessage", async (message) => {
        const user = users[socket.id];
        if (!user) return;

        // Save message to MongoDB
        const newMessage = new Message({
            username: user.username,
            room: user.room,
            text: message
        });

        await newMessage.save();

        io.to(user.room).emit("receiveMessage", {
            user: user.username,
            text: message
        });
    });

    socket.on("disconnect", () => {
        const user = users[socket.id];
        if (!user) return;

        socket.to(user.room).emit("receiveMessage", {
            user: "System",
            text: user.username + " left the room"
        });

        delete users[socket.id];
        updateUsers(user.room);
    });
});

function updateUsers(room) {
    const roomUsers = Object.values(users)
        .filter(u => u.room === room)
        .map(u => u.username);

    io.to(room).emit("updateUsers", roomUsers);
}

server.listen(3000, () => {
    console.log("Server running on port 3000");
});