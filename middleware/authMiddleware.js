import jwt from 'jsonwebtoken'
import Company from '../models/Company.js'
import User from '../models/User.js'

// Hybrid middleware for chat routes - supports both user and company authentication
export const protectChat = async (req, res, next) => {
    // Try to get token from both possible headers
    const userAuthHeader = req.headers.authorization
    const companyToken = req.headers.token
    
    const userToken = userAuthHeader && userAuthHeader.split(' ')[1]
    
    // If no token from either source, deny access
    if (!userToken && !companyToken) {
        return res.status(401).json({ 
            success: false, 
            message: 'Not authorized, Login Again' 
        })
    }
    
    try {
        // Try user authentication first
        if (userToken) {
            const decoded = jwt.verify(userToken, process.env.JWT_SECRET)
            const user = await User.findById(decoded.id).select('-password')
            
            if (user) {
                req.user = user
                req.authType = 'user'
                return next()
            }
        }
        
        // Try company authentication if user auth failed or wasn't attempted
        if (companyToken) {
            const decoded = jwt.verify(companyToken, process.env.JWT_SECRET)
            const company = await Company.findById(decoded.id).select('-password')
            
            if (company) {
                req.company = company
                req.authType = 'company'
                return next()
            }
        }
        
        // If we get here, authentication failed
        return res.status(401).json({ 
            success: false, 
            message: 'Authentication failed' 
        })
        
    } catch (error) {
        console.error('Chat Auth - Token verification failed:', error.message);
        res.status(401).json({ 
            success: false, 
            message: 'Token verification failed: ' + error.message 
        })
    }
}

// Middleware ( Protect Company Routes )
export const protectCompany = async (req, res, next) => {

    // Getting Token From Headers
    const token = req.headers.token
    
    if (!token) {
        return res.status(401).json({ success: false, message: 'Not authorized, Login Again' })
    }

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET)
        const company = await Company.findById(decoded.id).select('-password')
        
        if (!company) {
            return res.status(401).json({ success: false, message: 'Company not found' })
        }
        
        req.company = company
        next()

    } catch (error) {
        console.error('Company Auth - Token verification failed:', error.message);
        res.status(401).json({ success: false, message: 'Token verification failed: ' + error.message })
    }
}

// Middleware ( Protect User Routes )
export const protectUser = async (req, res, next) => {
    
    // Getting Token from Headers (Authorization: Bearer token)
    const authHeader = req.headers.authorization
    const token = authHeader && authHeader.split(' ')[1]

    if (!token) {
        return res.status(401).json({ success: false, message: 'Not authorized, Login Again' })
    }

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET)
        req.user = await User.findById(decoded.id).select('-password')
        
        if (!req.user) {
            return res.status(401).json({ success: false, message: 'User not found' })
        }

        next()

    } catch (error) {
        console.error('User Auth - Token verification failed:', error.message);
        res.status(401).json({ success: false, message: 'Token verification failed' })
    }
}