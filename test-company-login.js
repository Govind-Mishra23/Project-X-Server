import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcrypt';
import dotenv from 'dotenv';
import Company from './models/Company.js';

dotenv.config();

async function testCompanyLogin() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to DB');

    // Find all companies
    const companies = await Company.find().select('name email');
    console.log('🏢 Companies found:', companies.length);
    
    companies.forEach(company => {
      console.log(`- ${company.name} (${company.email})`);
    });

    if (companies.length > 0) {
      const firstCompany = companies[0];
      console.log('\n🔑 Generating test token for:', firstCompany.name);
      
      // Generate a token for testing
      const token = jwt.sign(
        { id: firstCompany._id },
        process.env.JWT_SECRET,
        { expiresIn: '7d' }
      );
      
      console.log('🎫 Test token:', token);
      console.log('\n📋 Test this with:');
      console.log(`curl -X GET "http://localhost:5001/api/chat/room/68d76d0430feb2ce2faf4ac4" -H "Content-Type: application/json" -H "token: ${token}"`);
    }

    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  }
}

testCompanyLogin();