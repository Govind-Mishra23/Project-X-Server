import './config/instrument.js'
import express from 'express'
import cors from 'cors'
import 'dotenv/config'
import connectDB, { isConnected } from './config/db.js'
import * as Sentry from "@sentry/node";
import { createServer } from 'http'
import { initializeSocket } from './utils/socket.js'
import companyRoutes from './routes/companyRoutes.js'
import connectCloudinary from './config/cloudinary.js'
import jobRoutes from './routes/jobRoutes.js'
import userRoutes from './routes/userRoutes.js'
import atsRoutes from './routes/atsRoutes.js'
import interviewRoutes from './routes/interviewRoutes.js'
import interviewPrepRoutes from './routes/interviewPrepRoutes.js'
import careerRoadmapRoutes from './routes/careerRoadmapRoutes.js'
import debugRoutes from './routes/debugRoutes.js'
import chatRoutes from './routes/chatRoutes.js'

// Initialize Express
const app = express()
const server = createServer(app)

// Middlewares - MUST be set up BEFORE Socket.IO initialization
// Parse CLIENT_URL in case it contains multiple comma-separated URLs
const clientUrls = process.env.CLIENT_URL
    ? process.env.CLIENT_URL.split(',').map(url => url.trim())
    : [];

const allowedOrigins = [
    ...clientUrls,
    'https://next-hire-peach.vercel.app',
    'https://next-hire-peach.vercel.app/',
    'http://localhost:5173',
    'http://localhost:5174'
].filter(Boolean);

console.log('Allowed Origins:', allowedOrigins);

const corsOptions = {
    origin: allowedOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'token'],
    optionsSuccessStatus: 200
};

app.use(cors(corsOptions));
app.options('*', cors(corsOptions)); // Handle preflight requests
app.use(express.json())

// Initialize Socket.IO - AFTER CORS middleware
const io = initializeSocket(server)

// Database connection state tracking
let dbInitialized = false

// Initialize database connection on startup
const initializeDatabase = async () => {
    if (!dbInitialized) {
        try {
            await connectDB()
            dbInitialized = true
            console.log('✅ Database connection established on startup')
        } catch (error) {
            console.error('❌ Database connection failed on startup:', error.message)
            console.error('❌ Database error details:', error)
            Sentry.captureException(error)
        }
    }
}

// Initialize database connection
initializeDatabase()
await connectCloudinary()

// Database connection middleware (fallback)
const ensureDbConnection = async (req, res, next) => {
    if (!isConnected()) {
        try {
            await connectDB()
            dbInitialized = true
            console.log('✅ Database connection established via middleware')
        } catch (error) {
            console.error('❌ Database connection failed in middleware:', error.message)
            console.error('❌ Database error details:', error)
            Sentry.captureException(error)
            return res.status(500).json({
                success: false,
                message: 'Database connection failed'
            })
        }
    }
    next()
}

// Apply database middleware to all API routes that need it
app.use('/api/company', ensureDbConnection)
app.use('/api/jobs', ensureDbConnection)
app.use('/api/users', ensureDbConnection)
app.use('/api/ats', ensureDbConnection)
app.use('/api/interviews', ensureDbConnection)
app.use('/api/interview-prep', ensureDbConnection)
app.use('/api/career-roadmap', ensureDbConnection)
app.use('/api/chat', ensureDbConnection)

// Routes
app.get('/', (req, res) => res.send("API Working"))
app.get('/health', (req, res) => {
    res.json({
        status: 'OK',
        timestamp: new Date().toISOString(),
        database: isConnected() ? 'Connected' : 'Disconnected',
        environment: {
            nodeEnv: process.env.NODE_ENV || 'development',
            port: process.env.PORT || 5000,
            hasMongoDB: !!process.env.MONGODB_URI,
            hasJwtSecret: !!process.env.JWT_SECRET
        }
    })
})
app.get("/debug-sentry", function mainHandler(req, res) {
    throw new Error("My first Sentry error!");
});
app.use('/api/company', companyRoutes)
app.use('/api/jobs', jobRoutes)
app.use('/api/users', userRoutes)
app.use('/api/ats', atsRoutes)
app.use('/api/interviews', interviewRoutes)
app.use('/api/interview-prep', interviewPrepRoutes)
app.use('/api/career-roadmap', careerRoadmapRoutes)
app.use('/api/debug', debugRoutes)
app.use('/api/chat', chatRoutes)

// Setup Sentry error handler
Sentry.setupExpressErrorHandler(app);

// Global Error Handler - MUST be after Sentry
app.use((err, req, res, next) => {
    console.error('❌ Unhandled Error:', err);
    console.error('Stack:', err.stack);

    // If headers already sent, delegate to default Express error handler
    if (res.headersSent) {
        return next(err);
    }

    res.status(500).json({
        success: false,
        message: 'Internal Server Error',
        error: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
});

// Start the server
const PORT = process.env.PORT || 5001
server.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
    console.log(`Socket.IO server initialized`);
})

export default app