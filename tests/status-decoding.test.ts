import snmpService from '../src/services/snmp.service';
import { apcPowernetProfile } from '../src/collectors/oid-profiles/apc-powernet';
import { rfc1628Profile } from '../src/collectors/oid-profiles/rfc1628';
import { OidProfile } from '../src/types/snmp.types';

const decode = (profile: OidProfile, values: Record<string, unknown>) =>
  snmpService.parseMetrics(
    Object.entries(values).map(([key, value]) => ({ oid: profile.oids[key], type: 2, value })),
    profile.oids,
    profile.transforms || {}
  );

const flags = (m: ReturnType<typeof decode>) => [m.onLine, m.onBattery, m.onBypass];

describe('APC PowerNet output status', () => {
  test.each([
    [2, 'onLine', [true, false, false]],
    [3, 'onBattery', [false, true, false]],
    [4, 'onSmartBoost', [true, false, false]],
    [5, 'timedSleeping', [false, false, false]],
    [6, 'softwareBypass', [false, false, true]],
    [7, 'off', [false, false, false]],
    [9, 'switchedBypass', [false, false, true]],
    [10, 'hardwareFailureBypass', [false, false, true]],
    [12, 'onSmartTrim', [true, false, false]],
  ])('%i (%s)', (code, _name, expected) => {
    expect(flags(decode(apcPowernetProfile, { outputSource: code }))).toEqual(expected);
  });

  test('alarm comes from the first state flag', () => {
    const healthy = '0001010000000000001000000000000000000000000000000010000000000000';
    const alarm = (v: string) =>
      decode(apcPowernetProfile, { alarmsPresent: Buffer.from(v) }).alarmsPresent;
    expect(alarm(healthy)).toBe(false);
    expect(alarm('1' + healthy.slice(1))).toBe(true);
  });
});

describe('RFC 1628 output source is unchanged', () => {
  test.each([
    [3, [true, false, false]],
    [4, [false, false, true]],
    [5, [false, true, false]],
  ])('%i', (code, expected) => {
    expect(flags(decode(rfc1628Profile, { outputSource: code }))).toEqual(expected);
  });

  test('falls back to RFC 1628 codes without transforms', () => {
    const m = snmpService.parseMetrics([{ oid: 'x', type: 2, value: 5 }], { outputSource: 'x' }, {});
    expect(flags(m)).toEqual([false, true, false]);
  });
});
