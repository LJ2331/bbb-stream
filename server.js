const express = require('express');
const cors = require('cors');
const axios = require('axios');
const path = require('path');

const app = express();
const PORT = 4000;

app.use(cors());

// Serve static files (index.html, style.css)
app.use(express.static(path.join(__dirname)));

// Proxy endpoint
app.get('/proxy', async (req, res) => {
    const { url } = req.query;

    if (!url) {
        return res.status(400).send('URL param is required');
    }

    try {
        const response = await axios({
            method: 'get',
            url: url,
            responseType: 'arraybuffer', // Get as buffer to handle both text and binary
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                'Origin': 'https://globoplay.globo.com',
                'Referer': 'https://globoplay.globo.com/'
            }
        });

        // Forward content-type
        const contentType = response.headers['content-type'];
        if (contentType) {
            res.setHeader('Content-Type', contentType);
        }
        res.setHeader('Access-Control-Allow-Origin', '*');

        // Check if it's an m3u8 playlist to rewrite
        if (contentType && (contentType.includes('application/vnd.apple.mpegurl') || contentType.includes('application/x-mpegURL') || url.includes('.m3u8'))) {
            let content = response.data.toString('utf-8');
            const baseUrl = url.substring(0, url.lastIndexOf('/') + 1);

            // Rewrite manifest lines
            const lines = content.split('\n');
            const modifiedLines = lines.map(line => {
                line = line.trim();
                if (!line || line.startsWith('#')) {
                    return line;
                }

                // Calculate absolute URL for the segment/playlist
                let absoluteUrl;
                if (line.startsWith('http')) {
                    absoluteUrl = line;
                } else {
                    absoluteUrl = baseUrl + line;
                }

                // Wrap in our proxy
                return `http://localhost:${PORT}/proxy?url=${encodeURIComponent(absoluteUrl)}`;
            });

            res.send(modifiedLines.join('\n'));
        } else {
            // Serve other content (TS segments, keys, etc.) directly
            res.write(response.data);
            res.end();
        }

    } catch (error) {
        console.error('Proxy Error:', error.message);
        if (error.response) {
            res.status(error.response.status).send(error.message);
        } else {
            res.status(500).send('Proxy Request Failed');
        }
    }
});

// Export for Vercel
if (require.main === module) {
    app.listen(PORT, () => {
        console.log(`\n🚀 Server running at: http://localhost:${PORT}`);
        console.log(`🎥 Stream accessible via local proxy.\n`);
    });
}

module.exports = app;
