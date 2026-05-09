#!/usr/bin/env node
const axios = require('axios');
const express = require('express');
const open = require('open');
const fs = require('fs');
const path = require('path');
const chalk = require('chalk');
const { table } = require('table');
const yargs = require('yargs/yargs');
const { hideBin } = require('yargs/helpers');

const BACKEND_URL = "http://localhost:8080";
const CRED_DIR = path.join(process.env.HOME || process.env.USERPROFILE, '.insighta');
const CRED_FILE = path.join(CRED_DIR, 'credentials.json');


// 🔥 REFRESH TOKEN HELPER
const refreshAccessToken = async () => {
    if (!fs.existsSync(CRED_FILE)) return null;

    const creds = JSON.parse(fs.readFileSync(CRED_FILE));

    try {
        const res = await axios.post(`${BACKEND_URL}/auth/refresh`, {
            refresh_token: creds.refresh_token
        });

        fs.writeFileSync(CRED_FILE, JSON.stringify(res.data));
        return res.data.access_token;

    } catch (e) {
        console.log(chalk.red("Session expired. Please login again."));
        fs.unlinkSync(CRED_FILE);
        process.exit(1);
    }
};


// 🔥 HEADERS (AUTO USE TOKEN)
const getHeaders = async () => {
    if (!fs.existsSync(CRED_FILE)) {
        console.log(chalk.red("Not logged in."));
        process.exit(1);
    }

    let creds = JSON.parse(fs.readFileSync(CRED_FILE));

    return {
        'Authorization': `Bearer ${creds.access_token}`,
        'X-API-Version': '1'
    };
};


yargs(hideBin(process.argv))

    // =========================
    // LOGIN
    // =========================
    .command('login', 'Authenticate with GitHub', {}, async () => {
        const app = express();

        const server = app.listen(3000, () => {
            const clientId = 'Ov23libTKVOGGXySyEwe';
            const redirectUri = 'http://localhost:3000/auth/github/callback';
            const state = Math.random().toString(36).substring(7);

            const authUrl = `https://github.com/login/oauth/authorize?client_id=${clientId}&redirect_uri=${redirectUri}&scope=user:email&state=${state}`;

            console.log(chalk.yellow('\n1. Open this URL in your browser:'));
            console.log(chalk.cyan(authUrl + '\n'));

            console.log(chalk.blue('2. Opening browser automatically...'));
            open(authUrl);
        });

        app.get('/auth/github/callback', async (req, res) => {
            const { code } = req.query;

            try {
                const response = await axios.get(
                    `${BACKEND_URL}/auth/github/callback?code=${code}`,
                    { headers: { 'X-API-Version': '1' } }
                );

                if (!fs.existsSync(CRED_DIR)) {
                    fs.mkdirSync(CRED_DIR, { recursive: true });
                }

                fs.writeFileSync(CRED_FILE, JSON.stringify(response.data));

                res.send("Login successful. You can close this tab.");
                console.log(chalk.green("✓ Successfully authenticated!"));

                server.close();
                process.exit(0);

            } catch (e) {
                console.error(chalk.red("Backend Error:"), e.response?.data || e.message);
                process.exit(1);
            }
        });
    })


    // =========================
    // PROFILES GROUP
    // =========================
    .command('profiles <command>', 'Profile operations', (yargs) => {

        return yargs

            // LIST
            .command('list', 'List profiles', (yargs) => {
                return yargs.option('gender', { type: 'string' });
            }, async (argv) => {
                try {
                    const res = await axios.get(`${BACKEND_URL}/api/profiles`, {
                        headers: await getHeaders()
                    });

                    const output = [['ID', 'Name', 'Gender', 'Age', 'Country']];

                    const profiles = res.data.data || res.data;

                    profiles.forEach(p => {
                        output.push([
                            p.id.substring(0,8),
                            p.name,
                            p.gender,
                            p.age,
                            p.country_id || p.countryId
                        ]);
                    });

                    console.log(table(output));

                } catch (e) {
                    console.log(chalk.red("Error fetching profiles:"));
                    console.log(e.response?.data || e.message);
                }
            })


            // CREATE
            .command('create', 'Create profile', (yargs) => {
                return yargs.option('name', { type: 'string', demandOption: true });
            }, async (argv) => {
                try {
                    const res = await axios.post(`${BACKEND_URL}/api/profiles`, {
                        name: argv.name
                    }, {
                        headers: await getHeaders()
                    });

                    console.log(chalk.green("✓ Profile created"));
                    console.log(res.data);

                } catch (e) {
                    console.log(chalk.red("Error creating profile"));
                }
            })


            // EXPORT
            .command('export', 'Export profiles', {}, async () => {
                try {
                    const res = await axios.get(`${BACKEND_URL}/api/profiles/export`, {
                        headers: await getHeaders()
                    });

                    const fileName = `profiles_${Date.now()}.csv`;

                    fs.writeFileSync(fileName, res.data);

                    console.log(chalk.green(`✓ Exported to ${fileName}`));

                } catch (e) {
                    console.log(chalk.red("Export failed"));
                }
            });

    })


    // =========================
    // LOGOUT
    // =========================
    .command('logout', 'Logout user', {}, async () => {
        if (!fs.existsSync(CRED_FILE)) {
            return console.log(chalk.red("Not logged in."));
        }

        const creds = JSON.parse(fs.readFileSync(CRED_FILE));

        await axios.post(`${BACKEND_URL}/auth/logout`, {
            refresh_token: creds.refresh_token
        });

        fs.unlinkSync(CRED_FILE);
        console.log(chalk.green("✓ Logged out successfully"));
    })


    // =========================
    // WHOAMI
    // =========================
    .command('whoami', 'Check login status', {}, () => {
        if (!fs.existsSync(CRED_FILE)) {
            return console.log(chalk.red("Not logged in."));
        }

        console.log(chalk.green("✓ Authenticated session active."));
    })


    .help()
    .parse();