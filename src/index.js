const core = require('@actions/core');

// Bounty Board API Client
class BountyClient {
  constructor(baseUrl) {
    this.baseUrl = baseUrl.replace(/\/$/, '');
  }

  async fetchBounties() {
    const response = await fetch(`${this.baseUrl}/bounties`);
    if (!response.ok) {
      throw new Error(`Failed to fetch bounties: ${response.status} ${response.statusText}`);
    }
    return response.json();
  }

  async claimBounty(bountyId, walletAddress) {
    const response = await fetch(`${this.baseUrl}/bounties/${bountyId}/claim`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ address: walletAddress })
    });
    
    const data = await response.json();
    
    if (!response.ok) {
      throw new Error(data.error || `Failed to claim bounty: ${response.status}`);
    }
    
    return data;
  }
}

// Filter bounties based on user criteria
function filterBounties(bounties, filters) {
  const {
    tags,
    minReward,
    maxReward,
    requiredSkills,
    minDaysUntilDeadline
  } = filters;

  const now = Date.now();
  const minDeadlineMs = now + (minDaysUntilDeadline * 24 * 60 * 60 * 1000);

  return bounties.filter(bounty => {
    // Only open bounties
    if (bounty.status !== 'open') {
      core.debug(`Skipping ${bounty.id}: status is ${bounty.status}`);
      return false;
    }

    // Check deadline
    if (bounty.deadline && bounty.deadline < minDeadlineMs) {
      core.debug(`Skipping ${bounty.id}: deadline too soon`);
      return false;
    }

    // Check reward range (reward is in micro units, 6 decimals for USDC)
    const rewardUsdc = parseInt(bounty.reward) / 1_000_000;
    
    if (minReward > 0 && rewardUsdc < minReward) {
      core.debug(`Skipping ${bounty.id}: reward ${rewardUsdc} below minimum ${minReward}`);
      return false;
    }
    
    if (maxReward && rewardUsdc > maxReward) {
      core.debug(`Skipping ${bounty.id}: reward ${rewardUsdc} above maximum ${maxReward}`);
      return false;
    }

    // Check tags (bounty must have at least one matching tag)
    if (tags.length > 0) {
      const bountyTags = (bounty.tags || []).map(t => t.toLowerCase());
      const hasMatchingTag = tags.some(tag => bountyTags.includes(tag.toLowerCase()));
      if (!hasMatchingTag) {
        core.debug(`Skipping ${bounty.id}: no matching tags`);
        return false;
      }
    }

    // Check required skills in requirements
    if (requiredSkills.length > 0) {
      const requirementsText = (bounty.requirements || []).join(' ').toLowerCase();
      const descriptionText = (bounty.description || '').toLowerCase();
      const fullText = requirementsText + ' ' + descriptionText;
      
      const hasAllSkills = requiredSkills.every(skill => 
        fullText.includes(skill.toLowerCase())
      );
      if (!hasAllSkills) {
        core.debug(`Skipping ${bounty.id}: missing required skills`);
        return false;
      }
    }

    return true;
  });
}

// Format bounty for logging
function formatBounty(bounty) {
  const rewardUsdc = parseInt(bounty.reward) / 1_000_000;
  const deadline = bounty.deadline ? new Date(bounty.deadline).toISOString().split('T')[0] : 'No deadline';
  return `[${bounty.id}] ${bounty.title} - ${rewardUsdc.toFixed(2)} USDC (deadline: ${deadline})`;
}

// Main action logic
async function run() {
  try {
    // Get inputs
    const walletAddress = core.getInput('wallet_address', { required: true });
    const tagsInput = core.getInput('tags');
    const minReward = parseFloat(core.getInput('min_reward')) || 0;
    const maxRewardInput = core.getInput('max_reward');
    const maxReward = maxRewardInput ? parseFloat(maxRewardInput) : null;
    const requiredSkillsInput = core.getInput('required_skills');
    const minDaysUntilDeadline = parseInt(core.getInput('min_days_until_deadline')) || 1;
    const maxClaimsPerRun = parseInt(core.getInput('max_claims_per_run')) || 3;
    const dryRun = core.getInput('dry_run') === 'true';
    const bountyApiUrl = core.getInput('bounty_api_url');

    // Parse comma-separated inputs
    const tags = tagsInput ? tagsInput.split(',').map(t => t.trim()).filter(Boolean) : [];
    const requiredSkills = requiredSkillsInput ? requiredSkillsInput.split(',').map(s => s.trim()).filter(Boolean) : [];

    // Validate wallet address
    if (!/^0x[a-fA-F0-9]{40}$/.test(walletAddress)) {
      throw new Error(`Invalid Ethereum wallet address: ${walletAddress}`);
    }

    core.info('🎯 Bounty Auto-Claim starting...');
    core.info(`   Wallet: ${walletAddress}`);
    core.info(`   Tags filter: ${tags.length > 0 ? tags.join(', ') : 'none'}`);
    core.info(`   Reward range: ${minReward}${maxReward ? ` - ${maxReward}` : '+'} USDC`);
    core.info(`   Required skills: ${requiredSkills.length > 0 ? requiredSkills.join(', ') : 'none'}`);
    core.info(`   Min days until deadline: ${minDaysUntilDeadline}`);
    core.info(`   Max claims per run: ${maxClaimsPerRun}`);
    core.info(`   Dry run: ${dryRun}`);
    core.info('');

    // Initialize client
    const client = new BountyClient(bountyApiUrl);

    // Fetch all bounties
    core.info('📡 Fetching bounties from API...');
    const allBounties = await client.fetchBounties();
    core.info(`   Found ${allBounties.length} total bounties`);

    // Filter bounties
    core.info('🔍 Filtering bounties...');
    const matchedBounties = filterBounties(allBounties, {
      tags,
      minReward,
      maxReward,
      requiredSkills,
      minDaysUntilDeadline
    });
    core.info(`   ${matchedBounties.length} bounties match criteria`);
    core.info('');

    // Log matched bounties
    if (matchedBounties.length > 0) {
      core.info('📋 Matching bounties:');
      matchedBounties.forEach(bounty => {
        core.info(`   ${formatBounty(bounty)}`);
      });
      core.info('');
    } else {
      core.info('😴 No bounties match your criteria. Try adjusting filters.');
    }

    // Claim bounties (with rate limiting)
    const claimedBounties = [];
    const bountiesToClaim = matchedBounties.slice(0, maxClaimsPerRun);
    let totalReward = 0;

    if (bountiesToClaim.length > 0 && !dryRun) {
      core.info(`🚀 Claiming ${bountiesToClaim.length} bounties...`);
      
      for (const bounty of bountiesToClaim) {
        try {
          core.info(`   Claiming: ${formatBounty(bounty)}`);
          const result = await client.claimBounty(bounty.id, walletAddress);
          
          if (result.status === 'claimed' && result.claimedBy?.toLowerCase() === walletAddress.toLowerCase()) {
            claimedBounties.push(bounty.id);
            totalReward += parseInt(bounty.reward) / 1_000_000;
            core.info(`   ✅ Successfully claimed!`);
          } else {
            core.warning(`   ⚠️ Claim response unexpected: ${JSON.stringify(result)}`);
          }
          
          // Rate limiting: small delay between claims
          if (bountiesToClaim.indexOf(bounty) < bountiesToClaim.length - 1) {
            await new Promise(resolve => setTimeout(resolve, 1000));
          }
        } catch (error) {
          core.warning(`   ❌ Failed to claim bounty ${bounty.id}: ${error.message}`);
        }
      }
    } else if (dryRun && bountiesToClaim.length > 0) {
      core.info('🔍 DRY RUN - Would claim these bounties:');
      bountiesToClaim.forEach(bounty => {
        core.info(`   ${formatBounty(bounty)}`);
        totalReward += parseInt(bounty.reward) / 1_000_000;
      });
    }

    // Set outputs
    core.setOutput('claimed_bounties', JSON.stringify(claimedBounties));
    core.setOutput('matched_bounties', JSON.stringify(matchedBounties.map(b => b.id)));
    core.setOutput('total_reward', totalReward.toFixed(2));
    core.setOutput('claim_count', claimedBounties.length.toString());

    // Summary
    core.info('');
    core.info('═══════════════════════════════════════');
    core.info('📊 Summary');
    core.info('═══════════════════════════════════════');
    core.info(`   Bounties matched: ${matchedBounties.length}`);
    core.info(`   Bounties claimed: ${dryRun ? `${bountiesToClaim.length} (dry run)` : claimedBounties.length}`);
    core.info(`   Total reward: ${totalReward.toFixed(2)} USDC`);
    core.info('═══════════════════════════════════════');

    // Create GitHub Actions summary
    await core.summary
      .addHeading('🎯 Bounty Auto-Claim Results')
      .addTable([
        [{data: 'Metric', header: true}, {data: 'Value', header: true}],
        ['Bounties Matched', matchedBounties.length.toString()],
        ['Bounties Claimed', dryRun ? `${bountiesToClaim.length} (dry run)` : claimedBounties.length.toString()],
        ['Total Reward', `${totalReward.toFixed(2)} USDC`],
        ['Mode', dryRun ? 'Dry Run' : 'Live']
      ])
      .addHeading('Claimed Bounties', 3)
      .addList(
        (dryRun ? bountiesToClaim : matchedBounties.filter(b => claimedBounties.includes(b.id)))
          .map(b => `${b.title} - ${(parseInt(b.reward) / 1_000_000).toFixed(2)} USDC`)
      )
      .write();

  } catch (error) {
    core.setFailed(`Action failed: ${error.message}`);
  }
}

run();
