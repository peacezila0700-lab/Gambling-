import test from 'node:test';
import assert from 'node:assert/strict';
import { getPhoneById, PHONE_CATALOG } from '../data/phones';
import { DEFAULT_PC_RIG } from '../data/pcAndShops';
import { computePcOsProfile, computeSmartphoneOsProfile } from './deviceOsEngine';

test('Smartphone OS profile scales boot/app latency and OS flavor realistically by phone hardware', () => {
  const budgetPhone = getPhoneById('phone_starter');
  const midPhone = PHONE_CATALOG.find((p) => p.tierTh === 'ระดับกลาง')!;
  const flagshipIphone = PHONE_CATALOG.find((p) => p.brand === 'Apple' && (p.tierTh === 'เรือธง' || p.tierTh === 'อัลตร้า'))!;
  const rogPhone = PHONE_CATALOG.find((p) => p.brand.toLowerCase().includes('rog') || p.brand.toLowerCase().includes('asus'))!;
  const luxuryPhone = PHONE_CATALOG.find((p) => p.tierTh === 'ลักชัวรีสั่งทำ')!;

  const budgetProfile = computeSmartphoneOsProfile(budgetPhone);
  const midProfile = computeSmartphoneOsProfile(midPhone);
  const iphoneProfile = computeSmartphoneOsProfile(flagshipIphone);
  const rogProfile = computeSmartphoneOsProfile(rogPhone);
  const luxuryProfile = computeSmartphoneOsProfile(luxuryPhone);

  assert.equal(budgetProfile.isBudgetSlow, true);
  assert.ok(budgetProfile.appLaunchDelayMs > midProfile.appLaunchDelayMs);
  assert.equal(iphoneProfile.appLaunchDelayMs, 0);
  assert.equal(iphoneProfile.osName, 'iOS');
  assert.equal(iphoneProfile.notchStyle, 'dynamic_island');
  assert.equal(rogProfile.osName, 'ROG Gaming UI');
  assert.equal(rogProfile.refreshHz, 165);
  assert.equal(luxuryProfile.performanceScore, 100);
  assert.ok(luxuryProfile.streamBonusPct > budgetProfile.streamBonusPct);
  assert.ok(iphoneProfile.maxRecentApps > budgetProfile.maxRecentApps);
});

test('Desktop PC OS profile scales SSD boot speed, RAM window pressure, and OBS quality by rig upgrades', () => {
  const starter = computePcOsProfile(DEFAULT_PC_RIG, 1, false, false);
  const starterHeavy = computePcOsProfile(DEFAULT_PC_RIG, 5, true, false);
  const proRig = {
    ...DEFAULT_PC_RIG,
    cpu: 4,
    gpu: 4,
    ram: 4,
    ssd: 4,
    motherboard: 4,
    cooling: 4,
    monitor: 4,
    camera: 4,
    mic: 4,
    chairDesk: 4,
  };
  const pro = computePcOsProfile(proRig, 5, true, true);

  assert.ok(starter.bootDelayMs > pro.bootDelayMs * 5, 'Gen5 RAID SSD should boot much faster than starter SATA SSD');
  assert.equal(starterHeavy.isRamConstrained, true, 'Starter 8GB RAM should hit pressure with 5 open windows + OBS');
  assert.ok(starterHeavy.ramUsagePct >= 85);
  assert.equal(pro.isRamConstrained, false, '192GB RAM workstation handles 5 windows + OBS + benchmark effortlessly');
  assert.equal(starter.streamMaxRes, '720p30');
  assert.equal(pro.streamMaxRes, '4K60 HDR');
  assert.ok(pro.streamIncomeMult > starter.streamIncomeMult * 3);
  assert.ok(pro.threeDMarkScore > starter.threeDMarkScore * 10);
  assert.ok(pro.cinebenchScore > starter.cinebenchScore * 8);
});

test('Desktop PC OS detects mismatched cooling bottleneck when CPU/GPU outpace stock cooler', () => {
  const hotMismatchRig = {
    ...DEFAULT_PC_RIG,
    cpu: 3,
    gpu: 3,
    cooling: 0,
  };
  const profile = computePcOsProfile(hotMismatchRig, 2, false, false);
  assert.match(profile.bottleneckTipTh, /Cooling|ระบายความร้อน/);
});
