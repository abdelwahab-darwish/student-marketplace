# Student Marketplace

A full-stack marketplace where students buy and sell study materials: notes, books, past papers and guides.

## Stack

- **API:** Node.js and Express REST API
- **Database:** PostgreSQL with a schema of foreign keys and check constraints
- **Auth:** bcrypt password hashing (cost 12) and JWT bearer-token sessions
- **Validation:** express-validator on every endpoint
- **Uploads:** Cloudinary, with a local disk fallback for development
- **Frontend:** vanilla HTML, CSS and JavaScript

## Features

- Register and log in, with passwords hashed by bcrypt and a signed JWT returned for the session
- Protected routes through middleware that verifies the bearer token on every request
- Item listings: create, browse, view detail, delete, and mark as sold
- Server-side validation of every input, with a global error handler returning consistent JSON errors
- Image uploads through Cloudinary or local storage
- Categories and condition constraints enforced at the database level

## Layout

```
.
├── index.html, item-detail.html, add-item.html
├── login.html, register.html, profile.html
├── css/styles.css
├── js/main.js
└── backend
    ├── package.json
    ├── .env.example
    └── src
        ├── server.js
        ├── config/       # database pool, schema, Cloudinary
        ├── middleware/   # JWT auth guard, error handler
        └── routes/       # auth, items, users
```

## Running it

```bash
cd backend
cp .env.example .env      # fill in DATABASE_URL and JWT_SECRET
npm install
psql "$DATABASE_URL" -f src/config/schema.sql
npm start
```

Then open `index.html`, or serve the frontend folder with any static server.

## Notes

`.env` is git-ignored. Use `.env.example` as the template and never commit real credentials.
