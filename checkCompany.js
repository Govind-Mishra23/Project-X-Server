import mongoose from "mongoose";
import Company from "./models/Company.js";
import 'dotenv/config'

const checkCompany = async () => {
    try {
        await mongoose.connect(process.env.MONGODB_URI);
        console.log('Connected to MongoDB');

        const companies = await Company.find({});
        console.log('Companies in database:');
        companies.forEach(company => {
            console.log(`- Email: ${company.email}, Name: ${company.name}, ID: ${company._id}`);
        });

        mongoose.connection.close();
        console.log('✅ Database connection closed');
    } catch (error) {
        console.error('Error:', error);
    }
};

checkCompany();