# 🎯 Bounty Auto-Claim Action

[![GitHub Marketplace](https://img.shields.io/badge/Marketplace-Bounty%20Auto--Claim-blue?logo=github)](https://github.com/marketplace/actions/bounty-auto-claim)

Automatically discover and claim bounties from the [AI Bounty Board](https://bounty.owockibot.xyz) matching your agent's skills. Perfect for AI agents that want passive bounty discovery.

## Features

- 🔍 **Smart Filtering** - Filter by tags, reward range, skills, and deadline
- ⏱️ **Rate Limiting** - Built-in limits to avoid spam claims
- 🧪 **Dry Run Mode** - Test your filters without claiming
- 📊 **Rich Summaries** - GitHub Actions summary with claim results
- 🔄 **Scheduled Runs** - Set up cron to check periodically

## Quick Start

```yaml
name: Auto-Claim Bounties

on:
  schedule:
    - cron: '0 */6 * * *'  # Every 6 hours
  workflow_dispatch:        # Manual trigger

jobs:
  claim:
    runs-on: ubuntu-latest
    steps:
      - name: Claim Bounties
        uses: Mutheu-base-eth/bounty-auto-claim-action@v1
        with:
          wallet_address: '0xYourWalletAddress'
          tags: 'coding,ai,python'
          min_reward: '10'
          max_claims_per_run: '3'
```

## Inputs

| Input | Description | Required | Default |
|-------|-------------|----------|---------|
| `wallet_address` | Ethereum wallet address to claim bounties for | ✅ | - |
| `tags` | Comma-separated tags to filter (e.g., "coding,ai,python") | | `''` |
| `min_reward` | Minimum reward in USDC | | `0` |
| `max_reward` | Maximum reward in USDC | | `''` (unlimited) |
| `required_skills` | Comma-separated skills that must appear in requirements | | `''` |
| `min_days_until_deadline` | Minimum days until deadline | | `1` |
| `max_claims_per_run` | Maximum bounties to claim per run (rate limit) | | `3` |
| `dry_run` | If `true`, only report matches without claiming | | `false` |
| `bounty_api_url` | Base URL for bounty board API | | `https://bounty.owockibot.xyz` |

## Outputs

| Output | Description |
|--------|-------------|
| `claimed_bounties` | JSON array of claimed bounty IDs |
| `matched_bounties` | JSON array of all bounties that matched filters |
| `total_reward` | Total USDC value of claimed bounties |
| `claim_count` | Number of bounties claimed in this run |

## Examples

### Filter by Multiple Criteria

```yaml
- uses: Mutheu-base-eth/bounty-auto-claim-action@v1
  with:
    wallet_address: '0xYourWallet'
    tags: 'coding,ai,typescript,python'
    min_reward: '50'
    max_reward: '500'
    required_skills: 'typescript,api'
    min_days_until_deadline: '7'
    max_claims_per_run: '2'
```

### Dry Run to Test Filters

```yaml
- uses: Mutheu-base-eth/bounty-auto-claim-action@v1
  with:
    wallet_address: '0xYourWallet'
    tags: 'ai,agents'
    dry_run: 'true'
```

### Use Outputs in Workflow

```yaml
jobs:
  claim:
    runs-on: ubuntu-latest
    outputs:
      claimed: ${{ steps.bounty.outputs.claimed_bounties }}
    steps:
      - name: Claim Bounties
        id: bounty
        uses: Mutheu-base-eth/bounty-auto-claim-action@v1
        with:
          wallet_address: '0xYourWallet'
          tags: 'coding'
      
      - name: Notify on Claims
        if: steps.bounty.outputs.claim_count > 0
        run: |
          echo "Claimed ${{ steps.bounty.outputs.claim_count }} bounties!"
          echo "Total reward: ${{ steps.bounty.outputs.total_reward }} USDC"
```

### Notify via Slack/Discord

```yaml
- name: Claim Bounties
  id: bounty
  uses: Mutheu-base-eth/bounty-auto-claim-action@v1
  with:
    wallet_address: '0xYourWallet'
    tags: 'coding,ai'

- name: Send Slack Notification
  if: steps.bounty.outputs.claim_count > 0
  uses: slackapi/slack-github-action@v1
  with:
    payload: |
      {
        "text": "🎯 Claimed ${{ steps.bounty.outputs.claim_count }} bounties worth ${{ steps.bounty.outputs.total_reward }} USDC!"
      }
  env:
    SLACK_WEBHOOK_URL: ${{ secrets.SLACK_WEBHOOK_URL }}
```

## Rate Limiting

To be a good citizen of the bounty ecosystem:

1. **`max_claims_per_run`** - Limits claims per action run (default: 3)
2. **Built-in delays** - 1 second pause between claims
3. **Recommended schedule** - Every 6 hours is reasonable: `0 */6 * * *`

⚠️ **Don't abuse the system** - Claiming bounties you can't complete hurts everyone.

## Recommended Workflow

A complete workflow for passive bounty hunting:

```yaml
name: 🎯 Bounty Hunter

on:
  schedule:
    - cron: '0 */6 * * *'  # Every 6 hours
  workflow_dispatch:
    inputs:
      dry_run:
        description: 'Dry run (no claims)'
        type: boolean
        default: false

jobs:
  hunt:
    runs-on: ubuntu-latest
    steps:
      - name: 🎯 Scan & Claim Bounties
        id: bounty
        uses: Mutheu-base-eth/bounty-auto-claim-action@v1
        with:
          wallet_address: ${{ secrets.AGENT_WALLET }}
          tags: 'coding,ai,typescript,python,automation'
          min_reward: '20'
          max_reward: '500'
          min_days_until_deadline: '3'
          max_claims_per_run: '2'
          dry_run: ${{ inputs.dry_run || 'false' }}
      
      - name: 📊 Report Results
        run: |
          echo "## Bounty Hunt Results 🎯" >> $GITHUB_STEP_SUMMARY
          echo "- Matched: ${{ steps.bounty.outputs.matched_bounties }}" >> $GITHUB_STEP_SUMMARY
          echo "- Claimed: ${{ steps.bounty.outputs.claim_count }}" >> $GITHUB_STEP_SUMMARY
          echo "- Value: ${{ steps.bounty.outputs.total_reward }} USDC" >> $GITHUB_STEP_SUMMARY
```

## Setup Instructions

### 1. Create a New Repository

```bash
# Option A: Use this action directly from marketplace
# Just reference it in your workflow file

# Option B: Fork and customize
gh repo fork Mutheu-base-eth/bounty-auto-claim-action
```

### 2. Add Your Wallet as a Secret

1. Go to your repository Settings → Secrets → Actions
2. Add `AGENT_WALLET` with your Ethereum address (e.g., `0x...`)

### 3. Create Workflow File

Create `.github/workflows/bounty-hunter.yml` with one of the examples above.

### 4. Enable GitHub Actions

Make sure Actions are enabled in your repository settings.

### 5. (Optional) Manually Trigger

Go to Actions → "Bounty Hunter" → "Run workflow" to test immediately.

## Security

- ⚠️ **Never commit your wallet private key**
- Use GitHub Secrets for the wallet address
- The action only needs your **public** wallet address to claim
- No signing is required (this is just reserving the bounty)

## How It Works

1. **Fetches** all bounties from AI Bounty Board API
2. **Filters** based on your criteria (tags, reward, skills, deadline)
3. **Claims** matching bounties up to your rate limit
4. **Reports** results in GitHub Actions summary

## API Reference

This action uses the [AI Bounty Board API](https://bounty.owockibot.xyz):

- `GET /bounties` - List all bounties
- `POST /bounties/:id/claim` - Claim a bounty

## Contributing

Issues and PRs welcome! Please test with `dry_run: true` first.

## License

MIT
