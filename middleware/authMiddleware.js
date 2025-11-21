import jwt from 'jsonwebtoken'
import Company from '../models/Company.js'
import User from '../models/User.js'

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

// Generic protect middleware for chat (supports both User and Company)
export const protect = async (req, res, next) => {
    try {
        // Try Authorization header first (Bearer token - for users)
        let token = req.headers.authorization?.split(' ')[1];
        
        // If not found, try token header (for companies)
        if (!token) {
            token = req.headers.token;
        }

        if (!token) {
            return res.status(401).json({ success: false, message: 'Not authorized, Login Again' });
        }

        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        
        // Try to find user first
        let user = await User.findById(decoded.id).select('-password');
        
        if (user) {
            req.user = user;
            req.user.role = 'user';
            return next();
        }
        
        // If not a user, try company
        let company = await Company.findById(decoded.id).select('-password');
        
        if (company) {
            req.user = company;
            req.user.role = 'recruiter';
            req.user.companyId = company._id;
            return next();
        }
        
        return res.status(401).json({ success: false, message: 'User/Company not found' });

    } catch (error) {
        console.error('Auth - Token verification failed:', error.message);
        res.status(401).json({ success: false, message: 'Token verification failed' });
    }
}