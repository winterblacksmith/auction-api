// Import required packages
const express = require('express');
const { Pool } = require('pg');
const { nanoid } = require('nanoid'); // For generating random codes

const app = express();
app.use(express.json()); // Allow API to read JSON
const PORT = process.env.PORT || 3000;

// Connect to the PostgreSQL database
// Render will provide this URL as an environment variable
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: {
    rejectUnauthorized: false
  }
});

// --- API ENDPOINTS ---

// 1. Called by the Bot: A user requests a code
app.post('/request-code', async (req, res) => {
  const { userId, username, type } = req.body; // type = 'seller' or 'buyer'

  try {
    const result = await pool.query(
      'INSERT INTO requests (user_id, username, request_type) VALUES ($1, $2, $3) RETURNING id',
      [userId, username, type]
    );
    const newRequestId = result.rows[0].id;
    res.status(201).json({ success: true, requestId: newRequestId });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Database error' });
  }
});

// 2. Called by the Bot (Admin): Admin approves a request
app.post('/approve-request', async (req, res) => {
  const { requestId } = req.body;
  const newCode = nanoid(8); // Generates a random 8-char code (e.g., 'aB3-sK9j')

  try {
    const result = await pool.query(
      'UPDATE requests SET status = $1, code = $2 WHERE id = $3 AND status = $4 RETURNING user_id, request_type',
      ['approved', newCode, requestId, 'pending']
    );

    if (result.rows.length > 0) {
      const { user_id, request_type } = result.rows[0];
      // Return everything the bot needs to notify the user
      res.status(200).json({ 
        success: true, 
        code: newCode, 
        userId: user_id,
        type: request_type
      });
    } else {
      res.status(404).json({ success: false, message: 'Request not found or already processed' });
    }
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Database error' });
  }
});

// 3. Called by your Website: Check if a code is valid
app.get('/check-code/:code', async (req, res) => {
  const { code } = req.params;

  try {
    const result = await pool.query(
      'SELECT request_type FROM requests WHERE code = $1 AND status = $2',
      [code, 'approved']
    );

    if (result.rows.length > 0) {
      res.status(200).json({ valid: true, type: result.rows[0].request_type });
    } else {
      res.status(404).json({ valid: false, message: 'Invalid or expired code' });
    }
  } catch (err) {
    console.error(err);
    res.status(500).json({ valid: false, message: 'Server error' });
  }
});


// Start the server
app.listen(PORT, () => {
  console.log(`API server listening on port ${PORT}`);
});