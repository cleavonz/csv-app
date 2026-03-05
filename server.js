const express = require('express');
const cors = require('cors');
const fs = require('fs');
const fsPromises = require('fs/promises');
const path = require('path');
const { parse } = require('csv-parse/sync');
const { stringify } = require('csv-stringify/sync');

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, 'data.csv');

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Simple Mutex for file locking to prevent race conditions
class Mutex {
  constructor() {
    this.locked = false;
    this.queue = [];
  }

  async lock() {
    return new Promise((resolve) => {
      if (!this.locked) {
        this.locked = true;
        resolve();
      } else {
        this.queue.push(resolve);
      }
    });
  }

  unlock() {
    if (this.queue.length > 0) {
      const nextResolve = this.queue.shift();
      nextResolve();
    } else {
      this.locked = false;
    }
  }
}

const fileMutex = new Mutex();

// Helper to read and parse CSV
async function readData() {
  await fileMutex.lock();
  try {
    const fileContent = await fsPromises.readFile(DATA_FILE, 'utf-8');
    const records = parse(fileContent, {
      columns: true,
      skip_empty_lines: true,
    });
    return records;
  } finally {
    fileMutex.unlock();
  }
}

// Helper to stringify and write CSV
async function writeData(records) {
  await fileMutex.lock();
  try {
    const csvString = stringify(records, { header: true });
    await fsPromises.writeFile(DATA_FILE, csvString, 'utf-8');
  } finally {
    fileMutex.unlock();
  }
}

// Ensure the data file exists
if (!fs.existsSync(DATA_FILE)) {
  fs.writeFileSync(DATA_FILE, 'id,type,name,description,masterId\n', 'utf-8');
}

// --- API Endpoints ---

// GET /api/data - Retrieve all records
app.get('/api/data', async (req, res) => {
  try {
    const records = await readData();
    res.json(records);
  } catch (err) {
    console.error('Error reading data:', err);
    res.status(500).json({ error: 'Failed to read data' });
  }
});

// POST /api/records - Create a new record
app.post('/api/records', async (req, res) => {
  try {
    const { type, name, description, masterId } = req.body;
    if (!type || !name) {
      return res.status(400).json({ error: 'Type and name are required' });
    }

    const records = await readData();
    
    // Generate simple numeric ID
    const maxId = records.reduce((max, r) => Math.max(max, parseInt(r.id) || 0), 0);
    const newId = (maxId + 1).toString();

    const newRecord = {
      id: newId,
      type,
      name,
      description: description || '',
      masterId: type === 'client' ? (masterId || '') : '',
    };

    records.push(newRecord);
    await writeData(records);

    res.status(201).json(newRecord);
  } catch (err) {
    console.error('Error creating data:', err);
    res.status(500).json({ error: 'Failed to create data' });
  }
});

// PUT /api/records/:id - Update a record
app.put('/api/records/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { type, name, description, masterId } = req.body;

    const records = await readData();
    const index = records.findIndex((r) => r.id === id);

    if (index === -1) {
      return res.status(404).json({ error: 'Record not found' });
    }

    records[index] = {
      ...records[index],
      type: type || records[index].type,
      name: name || records[index].name,
      description: description !== undefined ? description : records[index].description,
      masterId: (type === 'client' || records[index].type === 'client') ? (masterId !== undefined ? masterId : records[index].masterId) : '',
    };

    await writeData(records);
    res.json(records[index]);
  } catch (err) {
    console.error('Error updating data:', err);
    res.status(500).json({ error: 'Failed to update data' });
  }
});

// DELETE /api/records/:id - Delete a record
app.delete('/api/records/:id', async (req, res) => {
  try {
    const { id } = req.params;
    let records = await readData();
    const initialLength = records.length;
    
    // Find if the record is a master, to optionally cascade delete clients, or just delete the row.
    // The request is a simple CRUD interface, we'll just delete the specified row. 
    // If it's a master, we could choose to delete its clients too. Let's do a cascade delete for cleanliness.
    const recordToDelete = records.find(r => r.id === id);
    if (!recordToDelete) {
        return res.status(404).json({ error: 'Record not found' });
    }

    if (recordToDelete.type === 'master') {
        records = records.filter(r => r.id !== id && r.masterId !== id);
    } else {
        records = records.filter(r => r.id !== id);
    }

    if (records.length === initialLength) {
      return res.status(404).json({ error: 'Record not found' });
    }

    await writeData(records);
    res.json({ success: true, message: 'Record deleted' });
  } catch (err) {
    console.error('Error deleting data:', err);
    res.status(500).json({ error: 'Failed to delete data' });
  }
});

// Start server
app.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}`);
});
