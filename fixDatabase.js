import mongoose from 'mongoose';
import 'dotenv/config';

const fixDatabase = async () => {
    try {
        // Connect to MongoDB
        await mongoose.connect(process.env.MONGODB_URI);
        console.log('Connected to MongoDB');

        // Get the users collection
        const db = mongoose.connection.db;
        const collection = db.collection('users');

        // Drop the clerkId index
        try {
            await collection.dropIndex('clerkId_1');
            console.log('✅ Dropped clerkId_1 index');
        } catch (error) {
            if (error.code === 27) {
                console.log('Index clerkId_1 does not exist, skipping...');
            } else {
                console.error('Error dropping clerkId index:', error);
            }
        }

        // Clear all existing users to start fresh
        await collection.deleteMany({});
        console.log('✅ Cleared all users from database');

        // Close connection
        await mongoose.connection.close();
        console.log('✅ Database connection closed');
        
        process.exit(0);
    } catch (error) {
        console.error('Error fixing database:', error);
        process.exit(1);
    }
};

fixDatabase();