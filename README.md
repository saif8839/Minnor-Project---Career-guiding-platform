# PathFinder – Career Counselling Application

PathFinder is a modern, full-stack career guidance application. It features an interactive career tree that maps out educational pathways from 10th Class to specific job roles and skills, personalized career roadmap generation, and a directory of expert mentors.

## Tech Stack
* **Frontend**: React, Vite, Redux Toolkit, React Router, Tailwind CSS v4.
* **Backend**: Node.js, Express.js, Mongoose.
* **Database**: MongoDB (with zero-configuration automatic in-memory fallback).

---

## Prerequisites to Run on Any PC

Because this project is configured to be highly portable, you only need **one** piece of software installed on your computer to run it:

1. **Node.js**: Download and install the LTS version of Node.js from [nodejs.org](https://nodejs.org/). (This automatically installs `npm`, the Node Package Manager).
2. **Git** (Optional): To clone the repository, or you can simply transfer the project folder via a ZIP file or USB drive.

*Note: You do **not** need to install MongoDB on your PC. The application is configured with `mongodb-memory-server`, which will automatically download and run a temporary database in your system's memory if a local MongoDB installation is not found!*

---

## Setup Instructions

Once you have copied the `Minor-project` folder to a new PC, follow these steps:

### 1. Open the Project in a Terminal
Open your terminal (Command Prompt, PowerShell, or VS Code terminal) and navigate to the root folder of the project (where this `package.json` and `README.md` are located).

### 2. Install Dependencies
Run the following command in the root folder to install all required packages for both the client and the server:
```bash
npm install
```
*(Wait for this process to finish. It will download the packages into `node_modules` folders).*

### 3. Start the Application
Once the installation is complete, you can start the entire application (frontend + backend) with a single command:
```bash
npm run dev
```

### What happens when you run `npm run dev`?
1. The backend server starts on `http://localhost:5000`.
2. The Vite frontend development server starts on `http://localhost:5173`.
3. The server will try to connect to a local MongoDB instance. If it doesn't find one, it will **automatically download a temporary in-memory MongoDB engine**, start it, and instantly seed it with the massive career tree and mentor data. 
   *(Note: The very first time it does this on a new PC, it might take a minute or two to download the MongoDB binaries in the background. Just wait for the "🚀 Server running" and "🌱 Seed complete!" messages).*

### 4. Open the App
Open your web browser and go to:
**http://localhost:5173**

---

## Folder Structure
* `/client` - The Vite + React frontend code.
* `/server` - The Express.js backend API and database schemas.
* `/server/seed.js` - Contains the comprehensive database structure and data logic.

## Environment Variables (.env)
If you ever want to deploy this app to production, you will need to create a `.env` file in the `/server` folder and provide your own values:
```env
PORT=5000
MONGO_URI=your_mongodb_atlas_connection_string
JWT_SECRET=your_super_secret_jwt_key
```
