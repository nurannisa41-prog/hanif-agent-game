// economy.js — Port Meridian's dockside trade: sell survey data and ore, buy fuel
// and repairs, fit upgrades. Credits are what make a detour to port a real decision
// against the 20-day clock.

import { PORT, SURVEY } from './config.js';
import { logDiscovery } from './state.js';

/** Sell all survey data and ore in the hold. Returns credits earned. */
export function sellCargo(state) {
  const ship = state.ship;
  const earned = ship.data * SURVEY.dataValue + ship.ore * SURVEY.oreValue;
  if (earned <= 0) return 0;
  ship.credits += earned;
  ship.data = 0;
  ship.ore = 0;
  logDiscovery(state, 'Sold survey cargo (+' + earned + ' cr)', 'info');
  return earned;
}

/** Buy fuel up to the tank cap (1 credit per 2 fuel). Returns fuel bought. */
export function buyFuel(state) {
  const ship = state.ship;
  const want = Math.floor(ship.fuelMax - ship.fuel);
  const afford = ship.credits * 2;
  const bought = Math.min(want, afford);
  if (bought <= 0) return 0;
  ship.credits -= Math.ceil(bought / 2) * PORT.fuelPrice;
  ship.fuel += bought;
  logDiscovery(state, 'Refuelled (+' + bought + ' fuel)', 'info');
  return bought;
}

/** Repair hull up to cap (1 credit per 2 hull). Returns hull restored. */
export function repairHull(state) {
  const ship = state.ship;
  const want = Math.floor(ship.hullMax - ship.hull);
  const afford = ship.credits * 2;
  const fixed = Math.min(want, afford);
  if (fixed <= 0) return 0;
  ship.credits -= Math.ceil(fixed / 2) * PORT.repairPrice;
  ship.hull += fixed;
  logDiscovery(state, 'Hull repaired (+' + fixed + ')', 'info');
  return fixed;
}

/** Fit one upgrade (engine, scanner, tank, hull). Returns true when fitted. */
export function buyUpgrade(state, key) {
  const ship = state.ship;
  const spec = PORT.upgrades[key];
  if (!spec || ship.credits < spec.cost) return false;
  ship.credits -= spec.cost;
  ship.upgrades[key] += 1;
  if (key === 'tank') { ship.fuelMax += 40; ship.fuel += 40; }
  if (key === 'hull') { ship.hullMax += 40; ship.hull += 40; }
  logDiscovery(state, spec.label + ' fitted (Mk ' + (ship.upgrades[key] + 1) + ')', 'info');
  return true;
}
