# Operations support planning

An interactive planning dashboard for mining or other heavy-industry operations.

It maps the **operational value chain** (Plan → Develop → Extract → Process → Maintain → Deliver → Close)
against the **support systems** that serve every stage of it (workforce, engineering, supply,
infrastructure, fleet & equipment, and health, safety & environment), then shows how each
**operation** (here, three sample mines) draws on those support systems month by month.

**Views**

- **Operating model:** a value chain × support system grid, plus a timeline of each operation's activity and milestones.
- **Support systems:** for a single support system, the peak, average and quietest month, plus demand over time broken down by operation, stage or resource, and what it must provide to each operation.
- **Operations:** one operation's profile and milestones, plus what it draws from each support system.

**Data:** every figure is made-up sample data for Jan 2027 – Dec 2029. Each demand line ties an operation,
a value-chain stage and a support system to a resource, a month, a quantity and an indicative monthly cost.

**Using your own data:** all the data is in `data.js`, one CSV table per entry. `demand` has one row per
demand line (operation, stage, support system, resource, unit cost in $k per unit per month) and one column
per month. Leave `unit_cost_k` empty for support systems measured in $k. The other tables define the
operations, value-chain stages, support systems, the service each support system provides at each stage,
and milestones.

Open `index.html` in a browser, or turn on GitHub Pages for the repository to get a shareable link.
