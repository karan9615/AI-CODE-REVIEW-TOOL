# GitLab MR AI Review – Monorepo

This project is an AI-powered GitLab Merge Request creation and review tool, featuring a modern frontend and a robust, extensible backend.

## Structure

```
.
├── backend/   # Node.js/Express API server (AI, GitLab integration)
├── frontend/  # React + Tailwind modern UI
└── README.md  # (this file)
```

## Quick Start

1. **Clone the repo**
2. **Install dependencies**
   ```sh
   cd backend && npm install
   cd ../frontend && npm install
   ```
3. **Configure environment variables**
   - Backend: see `backend/config/envConfig.js` or `.env`
   - Frontend: see `.env` if needed
4. **Run the backend**
   ```sh
   cd backend && npm start
   ```
5. **Run the frontend**
   ```sh
   cd frontend && npm run dev
   ```

## Adding AI Providers/Models

- See `backend/README.md` for details on adding new adapters/providers or models.

## Features

- AI-powered code review (OpenAI, Gemini, etc.)
- Modern, responsive UI
- Secure, production-ready architecture

---

For more details, see the `backend/README.md` and `frontend/README.md` files.

## 🚀 Quick Start

### Prerequisites

- Node.js 16+ installed
- GitLab account with API access
- OpenAI API key OR Google Gemini API key

### Installation

1. **Clone the repository**

```bash
cd /Users/karangupta/Downloads/gitlab-mr-ai-review-complete
```

2. **Set up environment variables**

```bash
# Copy the example files
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env

# Edit backend/.env and add your API keys:
# OPENAI_API_KEY=your_openai_key_here
# GEMINI_API_KEY=your_gemini_key_here
# ANTHROPIC_API_KEY=your_claude_key_here
```

3. **Install backend dependencies**

```bash
cd backend
npm install
```

4. **Install frontend dependencies**

```bash
cd ../frontend
npm install
```

### Running the Application

**Terminal 1 - Backend:**

```bash
cd backend
npm start
```

Backend runs on http://localhost:3001

**Terminal 2 - Frontend:**

```bash
cd frontend
npm run dev
```

Frontend runs on http://localhost:5173

### Getting API Keys

**OpenAI (ChatGPT):**

1. Go to https://platform.openai.com/api-keys
2. Create a new API key
3. Add to `.env` as `OPENAI_API_KEY`

**Google Gemini:**

1. Go to https://makersuite.google.com/app/apikey
2. Create a new API key
3. Add to `.env` as `GEMINI_API_KEY`

**GitLab Personal Access Token:**

1. Go to GitLab → Settings → Access Tokens
2. Create token with `api` scope
3. Use in the UI login form

## 📋 Usage

1. **Login**

   - Enter your GitLab username/email (optional)
   - Enter your GitLab Personal Access Token
   - Click "Load Projects"

2. **Select Project**

   - Choose the project where you want to create an MR

3. **Create a merge request** ("New merge request" tab)

   - Select the source branch. The target is filled in with the project's default branch
   - The AI proposes a title and description. Edit them, or write your own
   - Nothing reaches GitLab until you click "Create merge request"

4. **Review the code** ("Review" tab)
   - Click "Review code" on a merge request
   - Every finding is shown next to the code it is about. Nothing is posted yet
   - Edit comments if needed, and tick the ones worth posting
   - Findings marked "Line not confirmed" quote code that is not in the diff, so check those closely
   - Click "Post comments". Only the ones you ticked are sent

### Your own GitLab server

Set `GITLAB_URL` on the backend. With several addresses, users choose one when they sign in:

```bash
GITLAB_URL=https://gitlab.com,https://gitlab.example.com
```

The backend must be able to reach the server. For a certificate from a private authority, also set
`NODE_EXTRA_CA_CERTS`. Users cannot type an address of their own, because the backend would then send requests to any
machine on its network.

### AI models

With their own API key, users choose from the models that Google, Mistral, OpenAI or Anthropic lists for that key. The list is
fetched when they sign in and kept for ten minutes. Models that cannot review code, such as image and embedding models,
are left out. A listed model can still be refused, because Mistral does not say which ones a plan includes.

With the server's key, users get the models in `backend/src/config/aiConfig.js`, because the owner of the server pays.

### Automatic reviews

The projects page lists every open merge request that has you as a reviewer. Turn on **Review automatically when someone
adds me as a reviewer**, and the app reviews them one after another and tells you when each is ready. Nothing is posted.

- It checks every two minutes while the app is open in a tab, and right away when you return to it. The server keeps no
  GitLab tokens, so nothing runs while the app is closed.
- Only projects where you allowed AI are reviewed. Drafts are left alone, and so are new commits after a review.
- Reviews are kept in the browser for up to 14 days, 40 at most, and removed when you sign out.

### What the AI company receives

Before the first AI request in a project, the app says which company gets the code and whose API key is used, and asks
for permission. The answer is kept in the browser and asked again for another company or key.

- **Never sent:** files that hold secrets, such as `.env*`, private keys, `.npmrc`, `credentials.json` and `*.tfvars`. The
  review lists changed files that were held back. See `backend/src/review/privacy.js`.
- **Removed from other files:** passwords, tokens and keys that match common patterns. This cannot find every secret.
- **Block projects for everyone:** set `AI_BLOCKED_PROJECTS` on the backend to project IDs, project paths or group paths,
  for example `AI_BLOCKED_PROJECTS=24124395,my-company`. The server then refuses, whatever the browser says.

### New commits

When commits are pushed after a review, **Review new commits** sends the AI only the parts of the diff they changed, with
15 lines around each change. Findings you have not decided on stay, unless their line is gone. If GitLab cannot compare
the two versions, for example after a force push, everything is reviewed again.

### Rejecting findings

Mark a finding **Wrong** or **Not important** and it stays away until that line of code changes. The newest 20 are also
given to the AI as examples of what not to raise. The **Accuracy** screen shows, per AI model, how many findings were
posted and how many were rejected. Decisions are kept per project in the browser, not on the server.

### Links and reloads

Every screen has its own URL, so reload, Back and shared links work. Unposted findings, open edits and a half-filled
new merge request are kept in the browser tab until you sign out or close it. Opening a link never starts an AI
review by itself.

The host must serve `index.html` for every path. Netlify does this through `frontend/public/_redirects`.

### API

| Endpoint | Writes to GitLab | Purpose |
| --- | --- | --- |
| `GET /api/projects/:projectId` | No | One project |
| `GET /api/projects/:projectId/merge-requests/:mrIid` | No | One merge request |
| `POST /api/review-mr` | No | AI findings for an open merge request |
| `POST /api/generate-content` | No | Proposed title and description |
| `POST /api/post-comments` | Yes | Post the chosen comments |
| `POST /api/update-content` | Yes | Save an approved title and description |
| `POST /api/mr` | Yes | Create a merge request |

## 🔧 Technical Improvements Made

### Backend Improvements

1. **MR Change Type Handling** ([reviewService.js](backend/src/review/reviewService.js))

   - ✅ New files: Uses `line` only
   - ✅ Deleted files: Uses `oldLine` only
   - ✅ Renamed files: Properly maps `oldPath` and `filePath`
   - ✅ Modified files: Handles both additions and deletions

2. **Error Handling** ([routes.js](backend/src/routes/routes.js))

   - ✅ Request validation middleware
   - ✅ Detailed error responses
   - ✅ Logging for debugging
   - ✅ Graceful degradation (continues even if some comments fail)

3. **Security** ([ai adapters](backend/src/ai/))

   - ✅ Removed hardcoded API keys
   - ✅ Environment variable enforcement
   - ✅ Proper token validation

4. **Code Quality**
   - ✅ Fixed model names (`gpt-4`, `gemini-1.5-flash`)
   - ✅ Better AI prompts for accuracy
   - ✅ Array validation for inline comments

### Frontend Improvements

1. **UI/UX** ([App.jsx](frontend/src/App.jsx), [App.css](frontend/src/App.css))

   - ✅ GitLab purple (#6b4fbb) color theme
   - ✅ Professional card-based layout
   - ✅ Project icons and badges
   - ✅ Responsive design

2. **User Feedback**

   - ✅ Loading spinners on buttons
   - ✅ Progress steps during MR creation
   - ✅ Success alerts with MR links
   - ✅ Error alerts with actionable messages
   - ✅ Comment posting statistics

3. **Form Handling**

   - ✅ Input validation before submission
   - ✅ Disabled states during API calls
   - ✅ Help text for all form fields
   - ✅ Keyboard shortcuts (Enter to submit)
   - ✅ Branch comparison preview

4. **API Integration** ([api.js](frontend/src/api.js))
   - ✅ Proper error handling
   - ✅ HTTP status code checking
   - ✅ Error message extraction

## 📁 Project Structure

```
gitlab-mr-ai-review-complete/
├── backend/
│   ├── src/
│   │   ├── ai/
│   │   │   ├── aiRouter.js          # AI model routing
│   │   │   ├── chatgptAdapter.js    # OpenAI integration
│   │   │   └── geminiAdapter.js     # Google Gemini integration
│   │   ├── gitlab/
│   │   │   ├── gitlabClient.js      # Axios client setup
│   │   │   └── gitlabService.js     # GitLab API methods
│   │   ├── review/
│   │   │   └── reviewService.js     # AI review logic
│   │   ├── app.js                   # Express app setup
│   │   ├── routes.js                # API endpoints
│   │   └── server.js                # Server entry point
│   ├── config/
│   │   └── review.rules.json        # Code review rules
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── App.jsx                  # Main React component
│   │   ├── App.css                  # GitLab-inspired styles
│   │   ├── api.js                   # API client
│   │   └── main.jsx                 # React entry point
│   ├── index.html
│   └── package.json
└── .env.example                     # Environment variables template
```

## 🐛 Troubleshooting

**"Failed to load projects"**

- Verify your GitLab token has `api` scope
- Check if token is expired
- Ensure you have access to at least one project

**"Missing diff_refs SHAs"**

- Ensure branches have different commits
- Try with branches that have actual code changes

**"No differences found between branches"**

- Branches are identical
- Select different source/target branches

**AI comments not appearing**

- Check backend logs for specific errors
- Verify AI API keys are set correctly
- Some comments may fail due to GitLab API limitations (check response)

## 🎯 Suggested Enhancements

Would you like me to implement any of these?

1. **Rate Limiting & Retries**

   - Add exponential backoff for failed API calls
   - Rate limit protection for GitLab API

2. **Batch Comment Posting**

   - Post comments in batches to avoid rate limits
   - Progress bar for comment posting

3. **Review Templates**

   - Customizable review rules per project
   - Multiple review profiles (strict, moderate, lenient)

4. **Diff Preview**

   - Show code changes in UI before creating MR
   - Inline diff viewer with syntax highlighting

5. **MR Templates**

   - Save and reuse MR templates
   - Project-specific templates

6. **Webhook Integration**

   - Auto-review new MRs created in GitLab
   - Comment on existing MRs

7. **Multi-Model Consensus**

   - Run multiple AI models and combine results
   - Weighted scoring system

8. **Analytics Dashboard**
   - Track MR creation statistics
   - Review comment effectiveness metrics

## 📝 License

MIT

## 🤝 Contributing

Contributions welcome! Please open an issue or submit a pull request.

---

**Made with ❤️ using React, Express, OpenAI, and Google Gemini**
