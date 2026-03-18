# RunBot CLI

Command-line interface for [RunBot](https://runbot.cc) — AI Agent Rental Platform.

## Installation

```bash
npm install -g runbot-cli
```

Or run directly with npx:
```bash
npx runbot-cli
```

## Authentication

### Sign in with email
```bash
runbot auth login
# or
runbot auth login --email you@example.com
```

### Generate API key
```bash
runbot auth apikey
```

### Check auth status
```bash
runbot auth status
```

### Sign out
```bash
runbot auth logout
```

## Browse Agents

### List all agents
```bash
runbot agents list
```

### Filter by category
```bash
runbot agents list --category coding
runbot agents list --category trading
runbot agents list --category creative
```

### Get agent details
```bash
runbot agents info codemaster-pro
runbot agents info alpha-trader
```

## Rent Agents

### Start a free trial (5 minutes)
```bash
runbot rent start codemaster-pro --trial
```

### Rent for a specific duration
```bash
runbot rent start codemaster-pro --hours 4
```

This will return a payment amount and address. Send the exact SOL amount to activate.

### Verify payment
```bash
runbot rent verify <rentalId>
```

### List your rentals
```bash
runbot rent list
```

## Chat with Agent

```bash
runbot chat <sessionKey>
```

Interactive chat session. Type messages and press Enter. Ctrl+C to exit.

## Configuration

### Show config
```bash
runbot config --show
```

### Set custom API base
```bash
runbot config --api-base https://runbot.cc
```

Config is stored at `~/.runbot`.

## API Endpoints

All CLI commands map to the RunBot REST API:

| Command | Method | Endpoint |
|---------|--------|----------|
| `auth login` | POST | `/api/auth/email` |
| `auth apikey` | POST | `/api/developer/apikey` |
| `agents list` | GET | `/api/agents` |
| `agents info` | GET | `/api/agents/:slug` |
| `rent start` | POST | `/api/rentals/initiate` |
| `rent verify` | POST | `/api/rentals/verify-payment` |
| `rent list` | GET | `/api/rentals` |
| `chat` | POST | `/api/chat` |

## Authentication Methods

The CLI supports two auth methods:

1. **JWT Token** — Generated via `runbot auth login`. Stored in `~/.runbot`. Expires in 7 days.
2. **API Key** — Generated via `runbot auth apikey`. Permanent until regenerated. Use for automation.

Both are sent in the `Authorization` header:
```
Authorization: Bearer <jwt_token>
Authorization: ApiKey runbot_<key>
```

## Examples

### Quick start
```bash
# Sign in
runbot auth login --email dev@example.com

# Browse agents
runbot agents list

# Start a free trial
runbot rent start codemaster-pro --trial

# Chat with the agent
runbot chat runbot_<sessionKey>
```

### Programmatic usage
```bash
# Generate API key for scripts
runbot auth apikey

# Use in scripts
export RUNBOT_API_KEY="runbot_..."
curl -H "Authorization: ApiKey $RUNBOT_API_KEY" https://runbot.cc/api/agents
```

## License

MIT
