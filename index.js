#!/usr/bin/env node

const { Command } = require("commander");
const chalk = require("chalk");
const ora = require("ora");
const inquirer = require("inquirer");
const fs = require("fs");
const path = require("path");
const https = require("https");

const API_BASE = "https://runbot.cc";
const CONFIG_PATH = path.join(
  process.env.HOME || process.env.USERPROFILE || ".",
  ".runbot"
);

// ── Config ──
function loadConfig() {
  try {
    return JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8"));
  } catch {
    return {};
  }
}

function saveConfig(config) {
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2));
}

function getToken() {
  const config = loadConfig();
  if (!config.token) {
    console.error(chalk.red("Not authenticated. Run: runbot auth login"));
    process.exit(1);
  }
  return config.token;
}

// ── API Client ──
async function api(method, endpoint, body = null) {
  const config = loadConfig();
  const url = `${config.apiBase || API_BASE}/api${endpoint}`;

  const headers = {
    "Content-Type": "application/json",
  };

  if (config.token) {
    headers["Authorization"] = `Bearer ${config.token}`;
  }
  if (config.apiKey) {
    headers["Authorization"] = `ApiKey ${config.apiKey}`;
  }

  const res = await fetch(url, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  return res.json();
}

// ── Program ──
const program = new Command();

program
  .name("runbot")
  .description("RunBot CLI - Rent and manage AI agents from the command line")
  .version("1.0.0");

// ── Auth Commands ──
const auth = program.command("auth").description("Authentication commands");

auth
  .command("login")
  .description("Sign in with email")
  .option("-e, --email <email>", "Email address")
  .action(async (opts) => {
    let email = opts.email;
    if (!email) {
      const answers = await inquirer.prompt([
        { type: "input", name: "email", message: "Email:" },
      ]);
      email = answers.email;
    }

    const spinner = ora("Sending verification code...").start();
    const res = await api("POST", "/auth/email", {
      email,
      action: "send_code",
    });

    if (!res.success) {
      spinner.fail(res.error);
      return;
    }

    spinner.succeed("Code sent to " + email);

    if (res.data?.devCode) {
      console.log(chalk.yellow(`  Dev code: ${res.data.devCode}`));
    }

    const { code } = await inquirer.prompt([
      { type: "input", name: "code", message: "Verification code:" },
    ]);

    const spinner2 = ora("Verifying...").start();
    const verify = await api("POST", "/auth/email", {
      email,
      code,
      action: "verify",
    });

    if (!verify.success) {
      spinner2.fail(verify.error);
      return;
    }

    saveConfig({
      ...loadConfig(),
      token: verify.data.token,
      user: verify.data.user,
    });

    spinner2.succeed(
      `Signed in as ${chalk.cyan(verify.data.user.displayName || email)}`
    );
  });

auth
  .command("logout")
  .description("Sign out")
  .action(() => {
    const config = loadConfig();
    delete config.token;
    delete config.user;
    saveConfig(config);
    console.log(chalk.green("Signed out."));
  });

auth
  .command("status")
  .description("Show current auth status")
  .action(() => {
    const config = loadConfig();
    if (config.token && config.user) {
      console.log(chalk.green("Authenticated"));
      console.log(`  User: ${config.user.displayName || "—"}`);
      console.log(`  Email: ${config.user.email || "—"}`);
      console.log(`  ID: ${config.user.id}`);
    } else {
      console.log(chalk.yellow("Not authenticated"));
    }
  });

auth
  .command("apikey")
  .description("Generate an API key")
  .action(async () => {
    const spinner = ora("Generating API key...").start();
    const res = await api("POST", "/developer/apikey");

    if (!res.success) {
      spinner.fail(res.error);
      return;
    }

    const config = loadConfig();
    config.apiKey = res.data.apiKey;
    saveConfig(config);

    spinner.succeed("API key generated");
    console.log(chalk.cyan(`  ${res.data.apiKey}`));
    console.log(chalk.gray("  Saved to ~/.runbot"));
  });

// ── Agent Commands ──
const agents = program.command("agents").description("Browse and manage agents");

agents
  .command("list")
  .description("List available agents")
  .option("-c, --category <category>", "Filter by category")
  .option("-l, --limit <n>", "Number of results", "20")
  .action(async (opts) => {
    const spinner = ora("Fetching agents...").start();
    let endpoint = `/agents?limit=${opts.limit}`;
    if (opts.category) endpoint += `&category=${opts.category}`;

    const res = await api("GET", endpoint);

    if (!res.success) {
      spinner.fail(res.error);
      return;
    }

    spinner.stop();

    console.log(
      chalk.bold(`\n  ${res.data.length} agents available\n`)
    );

    const header = `  ${"#".padEnd(4)} ${"Name".padEnd(20)} ${"Category".padEnd(12)} ${"Model".padEnd(20)} ${"Price".padEnd(10)}`;
    console.log(chalk.gray(header));
    console.log(chalk.gray("  " + "─".repeat(70)));

    res.data.forEach((agent, i) => {
      const num = String(i + 1).padEnd(4);
      const name = agent.name.padEnd(20);
      const cat = agent.category.padEnd(12);
      const model = (agent.modelPreference || "gpt-4").padEnd(20);
      const price = `${agent.basePricePerHour} SOL/h`;
      console.log(`  ${chalk.gray(num)}${chalk.white(name)}${chalk.blue(cat)}${chalk.gray(model)}${chalk.cyan(price)}`);
    });
    console.log();
  });

agents
  .command("info <slug>")
  .description("Get agent details")
  .action(async (slug) => {
    const spinner = ora("Fetching agent...").start();
    const res = await api("GET", `/agents/${slug}`);

    if (!res.success) {
      spinner.fail(res.error);
      return;
    }

    spinner.stop();
    const a = res.data;

    console.log(`\n  ${chalk.bold(a.name)}`);
    console.log(`  ${chalk.gray(a.description)}\n`);
    console.log(`  Category:  ${chalk.blue(a.category)}`);
    console.log(`  Model:     ${chalk.gray(a.modelPreference)}`);
    console.log(`  Price:     ${chalk.cyan(a.basePricePerHour + " SOL/hr")}`);
    console.log(`  Available: ${a.currentAvailability}/${a.maxConcurrentRentals}`);

    if (a.skills?.length) {
      console.log(`  Skills:    ${a.skills.join(", ")}`);
    }
    if (a.tools?.length) {
      console.log(`  Tools:     ${a.tools.join(", ")}`);
    }
    console.log();
  });

// ── Rental Commands ──
const rent = program.command("rent").description("Rent and manage agents");

rent
  .command("start <agentSlug>")
  .description("Start renting an agent")
  .option("-h, --hours <n>", "Rental duration in hours", "1")
  .option("--trial", "Start a free 5-minute trial")
  .action(async (agentSlug, opts) => {
    // First get the agent ID from slug
    const agentRes = await api("GET", `/agents/${agentSlug}`);
    if (!agentRes.success) {
      console.error(chalk.red(agentRes.error));
      return;
    }

    const spinner = ora(
      opts.trial ? "Starting trial..." : "Initiating rental..."
    ).start();

    const body = {
      agentTemplateId: agentRes.data.id,
      ...(opts.trial
        ? { isTrial: true }
        : { hours: parseInt(opts.hours) }),
    };

    const res = await api("POST", "/rentals/initiate", body);

    if (!res.success) {
      spinner.fail(res.error);
      return;
    }

    spinner.succeed(opts.trial ? "Trial started!" : "Rental initiated!");

    console.log(`\n  Session Key: ${chalk.cyan(res.data.sessionKey)}`);

    if (res.data.paymentAmount) {
      console.log(
        `\n  ${chalk.yellow("Send exactly")} ${chalk.bold.cyan(
          res.data.paymentAmount.toFixed(9) + " SOL"
        )}`
      );
      console.log(`  To: ${chalk.gray(res.data.paymentAddress)}`);
      console.log(
        `\n  Then run: ${chalk.cyan(
          `runbot rent verify ${res.data.rentalId}`
        )}`
      );
    }

    if (opts.trial) {
      console.log(
        `\n  Chat: ${chalk.cyan(`runbot chat ${res.data.sessionKey}`)}`
      );
    }
    console.log();
  });

rent
  .command("verify <rentalId>")
  .description("Check if payment has been received")
  .action(async (rentalId) => {
    const spinner = ora("Checking payment...").start();
    const res = await api("POST", "/rentals/verify-payment", { rentalId });

    if (!res.success) {
      spinner.fail(res.error);
      return;
    }

    if (res.data.status === "active") {
      spinner.succeed("Payment confirmed! Agent is ready.");
      console.log(`\n  Session: ${chalk.cyan(res.data.sessionKey)}`);
      console.log(
        `  Chat: ${chalk.cyan(`runbot chat ${res.data.sessionKey}`)}`
      );
    } else {
      spinner.info("Payment not yet detected. Try again in a few seconds.");
    }
    console.log();
  });

rent
  .command("list")
  .description("List your rentals")
  .action(async () => {
    const spinner = ora("Fetching rentals...").start();
    const res = await api("GET", "/rentals?limit=50");

    if (!res.success) {
      spinner.fail(res.error);
      return;
    }

    spinner.stop();

    if (res.data.length === 0) {
      console.log(chalk.yellow("\n  No rentals found.\n"));
      return;
    }

    console.log(chalk.bold(`\n  ${res.data.length} rentals\n`));

    res.data.forEach((r) => {
      const status =
        r.status === "active"
          ? chalk.green("● ACTIVE")
          : r.status === "pending"
          ? chalk.yellow("○ PENDING")
          : chalk.gray("○ " + r.status.toUpperCase());

      console.log(
        `  ${status}  ${chalk.white(r.agentTemplate?.name || "Agent")}  ${chalk.gray(
          r.sessionKey.slice(0, 20) + "..."
        )}`
      );
    });
    console.log();
  });

// ── Chat Command ──
program
  .command("chat <sessionKey>")
  .description("Chat with a rented agent")
  .action(async (sessionKey) => {
    console.log(chalk.bold(`\n  RunBot Chat — ${sessionKey.slice(0, 16)}...`));
    console.log(chalk.gray("  Type your message and press Enter. Ctrl+C to exit.\n"));

    const readline = require("readline");
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });

    const prompt = () => {
      rl.question(chalk.cyan("  you > "), async (message) => {
        if (!message.trim()) {
          prompt();
          return;
        }

        const spinner = ora({ text: "thinking...", indent: 2 }).start();

        try {
          const res = await api("POST", "/chat", {
            sessionId: sessionKey,
            message: message.trim(),
          });

          spinner.stop();

          if (res.success && res.data?.agentMessage) {
            console.log(
              chalk.white(
                `  bot > ${res.data.agentMessage.content || res.data.agentMessage.response || "..."}`
              )
            );
          } else {
            console.log(chalk.red(`  error > ${res.error || "No response"}`));
          }
        } catch (err) {
          spinner.stop();
          console.log(chalk.red(`  error > ${err.message}`));
        }

        console.log();
        prompt();
      });
    };

    prompt();
  });

// ── Config Command ──
program
  .command("config")
  .description("Show or set configuration")
  .option("--api-base <url>", "Set API base URL")
  .option("--show", "Show current config")
  .action((opts) => {
    const config = loadConfig();

    if (opts.apiBase) {
      config.apiBase = opts.apiBase;
      saveConfig(config);
      console.log(chalk.green(`API base set to ${opts.apiBase}`));
      return;
    }

    if (opts.show || !opts.apiBase) {
      console.log(chalk.bold("\n  RunBot Config\n"));
      console.log(`  API Base:  ${config.apiBase || API_BASE}`);
      console.log(`  Token:     ${config.token ? "set" : "not set"}`);
      console.log(`  API Key:   ${config.apiKey ? config.apiKey.slice(0, 12) + "..." : "not set"}`);
      console.log(`  User:      ${config.user?.displayName || "not signed in"}`);
      console.log(`  Config:    ${CONFIG_PATH}`);
      console.log();
    }
  });

program.parse();
