# Project Synopsis: PathFinder - AI-Powered Career Counselling System

## 1. Project Title
**PathFinder:** An Interactive, Tree-Based Career Exploration and Mentorship Platform.

## 2. Introduction
Choosing the right career path is one of the most critical and overwhelming decisions for students. With the rapid emergence of new technologies and job roles, traditional career counseling often falls short in providing dynamic, personalized, and up-to-date guidance. **PathFinder** is a full-stack web application designed to solve this problem by offering an interactive, visual career tree that guides students from their current educational stage (e.g., 10th class, 12th class) to their dream job or skill level.

## 3. Problem Statement
Students often lack clear visibility into the various career trajectories available to them. They struggle to connect their current academic choices (streams, subjects) to tangible college branches and future job roles. Furthermore, accessing real-world guidance from industry professionals is difficult. There is a need for a unified platform that not only maps out career paths visually but also connects students with expert mentors.

## 4. Proposed Solution & Objectives
PathFinder aims to democratize career counseling by providing an intuitive, data-driven platform. 
**Key Objectives:**
*   To develop an intelligent search engine that allows students to start their career exploration from any node (class, subject, skill, or job).
*   To visualize career paths using an interactive, top-down tree structure.
*   To generate personalized career summaries detailing expected timelines, outcomes, and advice based on the selected path.
*   To bridge the gap between students and professionals through an Expert Mentor module featuring video guidance.
*   To provide a secure, scalable, and responsive user experience.

## 5. Technology Stack
The application is built using the **MERN** stack (modified with Vite and Tailwind):
*   **Frontend:** React.js (Vite), Tailwind CSS, Redux Toolkit (State Management), Axios.
*   **Backend:** Node.js, Express.js.
*   **Database:** MongoDB (Mongoose) with Text Indexing for optimized search.
*   **Authentication:** JSON Web Tokens (JWT), bcryptjs for password hashing.

## 6. System Architecture (High Level)
*   **Client Tier:** A responsive React SPA (Single Page Application) that manages UI state and communicates with the backend via REST APIs. Redux is used heavily to manage the global state of the career tree, search results, and authentication.
*   **Application Tier:** Express.js server handling business logic, authentication middleware, tree traversal algorithms, and summary generation.
*   **Data Tier:** MongoDB database storing structured collections for `Users`, `Nodes` (career path elements), `Experts`, and `Summaries`. The `Nodes` collection utilizes self-referencing (`parentId`) to build the tree hierarchy.

## 7. Key Features & Modules
1.  **Smart Search Entry Point:** A robust search bar with fuzzy matching (using MongoDB text indexes and regex fallback) that allows users to find classes, subjects, jobs, or skills.
2.  **Interactive Career Tree:** Dynamic rendering of child nodes based on the user's selection, building a continuous path (breadcrumb trail) towards a career goal.
3.  **Path Summarization:** An algorithm that analyzes the selected path and generates a comprehensive report including career outcomes, timeline estimates, and personalized advice.
4.  **Expert Mentorship Hub:** A dedicated section where verified professionals (Experts) can upload video guidance, and students can filter and view content specific to their field of interest.
5.  **Role-Based Access Control (RBAC):** Secure authentication separating `student` and `expert` privileges.

## 8. Future Scope
*   **AI Integration:** Implement Generative AI (like Gemini or OpenAI) to generate hyper-personalized path summaries and real-time Q&A chatbots.
*   **Community Forums:** Add discussion boards for peer-to-peer interactions.
*   **Job/College API Integration:** Connect with external APIs to show real-time college admissions data or active job listings related to the final career node.
*   **Psychometric Testing:** Integrate aptitude tests to auto-suggest optimal starting nodes.

## 9. Conclusion
PathFinder successfully provides a structured, visually engaging, and highly informative solution to career planning. By combining a unique tree-traversal approach with real-world expert mentorship, it empowers students to make informed decisions about their academic and professional futures.
