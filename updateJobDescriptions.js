import 'dotenv/config'
import connectDB from './config/db.js'
import Job from './models/Job.js'

const jobUpdates = [
    {
        title: 'Senior React Developer',
        description: 'We are seeking a highly skilled Senior React Developer to lead our frontend development efforts. The ideal candidate will have extensive experience with React.js, Redux, and modern JavaScript (ES6+). You will be responsible for architecting scalable UI components, optimizing performance, and mentoring junior developers. Strong problem-solving skills and a passion for building user-centric applications are essential.'
    },
    {
        title: 'developer',
        description: 'We are looking for a versatile Developer to join our dynamic team. In this role, you will contribute to the design, development, and maintenance of software applications. You should be proficient in at least one major programming language and have a solid understanding of software engineering principles. Collaboration, adaptability, and a willingness to learn new technologies are key to success in this position.'
    },
    {
        title: 'designer',
        description: 'We are hiring a creative Designer to craft visually stunning and user-friendly experiences. You will collaborate with product managers and developers to translate requirements into intuitive design solutions. Proficiency in design tools such as Figma, Adobe XD, or Sketch is required. A strong portfolio demonstrating your expertise in UI/UX design, typography, and color theory is highly desirable.'
    },
    {
        title: 'frontend developer',
        description: 'We are seeking a motivated Frontend Developer to build responsive and interactive web applications. You will work closely with designers and backend developers to implement user interfaces using HTML, CSS, and JavaScript. Experience with modern frameworks like React, Vue, or Angular is a plus. Attention to detail and a commitment to delivering high-quality code are essential.'
    },
    {
        title: 'teacher',
        description: 'We are looking for a passionate Teacher to inspire and educate students. You will be responsible for preparing lesson plans, delivering engaging lectures, and assessing student progress. Excellent communication skills, patience, and a dedication to fostering a positive learning environment are required. Experience in [Subject/Field] is preferred.'
    },
    {
        title: 'manager',
        description: 'We are seeking an experienced Manager to oversee team operations and drive project success. You will be responsible for setting goals, managing resources, and ensuring timely delivery of projects. Strong leadership, communication, and organizational skills are essential. The ideal candidate will have a proven track record of motivating teams and achieving business objectives.'
    }
]

const updateJobs = async () => {
    try {
        await connectDB()
        console.log('Database connected')

        for (const update of jobUpdates) {
            const result = await Job.updateMany(
                { title: update.title },
                { $set: { description: update.description } }
            )
            console.log(`Updated ${result.modifiedCount} jobs with title "${update.title}"`)
        }

        console.log('All updates completed')
        process.exit(0)
    } catch (error) {
        console.error('Error updating jobs:', error)
        process.exit(1)
    }
}

updateJobs()
