# Project Tracking Application
 I want to build a Project Management application intended for both development and network engineering related projects.  I currently use OneNote to track notes and information on a per project basis but I'd like something a little more customized.  At a high level, it should be designed to help define and prioritize tasks, store information, and track time spent.

 ## Features Detailed
        - Task creation, management, prioritization.
        - Time tracking
            - Daily/Weekly/Monthly timesheet display based on project/billing codes assigned by project to help facilitate time entry in to corporate systems.
        - Document organization
        - Some form of email management/organization
        - Mindmap, lucid/visio type board, workflow design, or other similar functionality that could be used to conceptualize, brainstorm, and plan.
        - Toggle a project as a development project which would enable features like:
            - Integrated per project GIT management similar to something like GitKraken or Fork
            - Git repo (Bitbucket, Github, etc) integrations
            - Jira, ADO, Trello, and other agile style integrations.
            - VS Code extension/integration

## Technology
I'd prefer it to be a standalone app rather than a locally hosted web app like some of our other projects.  Ideally we can build it in a way that we can have both MacOS and Windows versions.  From what I've read, Electron, JavaScript/TypeScript, HTML5, and node.js may make sense.  That's what GitKraken is using.  Fork uses Swift for Mac and C# WPF for windows and may be more difficult to manage 2 separate implementations. I'm also open to other tech stacks that may make more sense.