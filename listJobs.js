import 'dotenv/config'
import connectDB from './config/db.js'
import Job from './models/Job.js'

const listJobs = async () => {
    try {
        await connectDB()
        console.log('Database connected')

        const jobs = await Job.find({}, 'title description')
        console.log('Found', jobs.length, 'jobs')

        jobs.forEach(job => {
            console.log(`\nTitle: ${job.title}`)
            console.log(`Description: ${job.description.substring(0, 100)}...`)
        })

        process.exit(0)
    } catch (error) {
        console.error('Error:', error)
        process.exit(1)
    }
}

listJobs()
