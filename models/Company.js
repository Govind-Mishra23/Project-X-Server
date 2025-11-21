import mongoose from "mongoose";

const companySchema = new mongoose.Schema({
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    image: { type: String , required: true },
    password: { type: String, required: true },
    phone: { type: String },
    website: { type: String },
    address: { type: String },
    description: { type: String },
    
    // Chat and Presence fields
    lastSeen: {
        type: Date,
        default: Date.now
    },
    isOnline: {
        type: Boolean,
        default: false
    },
    socketId: {
        type: String,
        default: null
    }
    // Add other company-specific fields as needed
});

const Company = mongoose.model("Company", companySchema);

export default Company;
