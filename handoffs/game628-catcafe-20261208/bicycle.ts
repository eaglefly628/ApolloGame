import {clamp} from '@engine/math/scalar.js';
import type {Command, Fact, LifeState} from './cart/logic.js';
import {CASE_TIMES, causal, type CaseData, type CasePorts} from './case-types.js';
import config from './bicycle-config.json';

/** Local draft values, not a finalized wage or skill balance. */
export const BICYCLE_CONFIG = Object.freeze({...config, availableMinute: CASE_TIMES.diagnose});
const inspectionTime = String(Math.floor(CASE_TIMES.diagnose / 60)).padStart(2, '0')
  + ':' + String(CASE_TIMES.diagnose % 60).padStart(2, '0');

const WORKERS = ['player', 'resident-19'];
const ACCEPTANCE = ['player', 'resident-19', 'resident-08'];
const COMMANDS = new Set([
  'bike-accept', 'bike-spin', 'bike-brake', 'bike-fender',
  'bike-adjust', 'bike-road', 'bike-return',
]);

/** Bounded cart rule: no world clock, inventory, balance or transaction copy. */
export function runBike(s: LifeState, c: Command, p: CasePorts): string | undefined {
  if (!c.kind.startsWith('bike-')) return undefined;
  if (!COMMANDS.has(c.kind)) throw Error('未知自行车操作。');
  if (s.era !== 'modern' || !['bike-repair', 'bike-pickup'].includes(s.location)) {
    throw Error('请到现代修车铺的检修位或取车位操作。');
  }
  const order = causal(s), bike = order.bike;
  if (c.target !== undefined && c.target !== order.orderId) throw Error('这不是当前保留的维修单。');
  if (c.item !== undefined || (c.kind !== 'bike-adjust' && c.amount !== undefined)) {
    throw Error('这项维修操作不接受物品或额外数值。');
  }
  if (bike.doneBy === 'npc') throw Error('露米已修好这辆车，不能再接单或领取玩家工钱。');
  if (bike.paid || bike.doneBy === 'player') {
    if (c.kind === 'bike-return') return '这张维修单已经验收结账，不会重复发放工资或经验。';
    throw Error('这张维修单已经验收完成。');
  }

  const evidence = (kind: string): string[] => s.events
    .filter(e => e.case?.orderId === order.orderId && e.kind === kind)
    .slice(-1)
    .map(e => e.id);
  const observe = (
    suffix: string, kind: string, claim: string, owners = WORKERS,
    proof: string[] = [], corrects?: string,
  ): Fact => {
    const data: CaseData = {
      orderId: order.orderId, topic: 'bicycle-noise',
      claim: kind === 'bike-diagnosed' ? 'fender-contact' : kind === 'bike-returned' ? 'repaired' : kind,
      certainty: 'observed', evidence: proof, ...(corrects ? {corrects} : {}),
    };
    const event = p.emit(`${order.orderId}:player-${suffix}:${c.id}`, kind, claim, [...owners], data);
    for (const owner of owners) {
      p.learn(owner, event, [claim], owner === 'player' ? 'experience' : 'witness', undefined, corrects);
    }
    return event;
  };

  if (c.kind === 'bike-accept') {
    if (bike.accepted) return '这辆车已为你保留，还是同一张维修单。';
    bike.accepted = true;
    observe('accepted', 'bike-accepted', '玩家接下启明这辆自行车的检修单，露米保留车辆，等待到检修时段亲手检查。', ACCEPTANCE);
    return '露米：车给你留着。到本单第 ' + order.day + ' 日' + inspectionTime + '后，先转轮听一听。';
  }
  if (!bike.accepted) throw Error('先接下并保留这张维修单，不能旁观后直接领工钱。');
  if (s.townDay < order.day || (s.townDay === order.day && s.minute < CASE_TIMES.diagnose)) {
    throw Error('车辆还未到检修时段，请等本单第 ' + order.day + ' 日' + inspectionTime + '。');
  }
  if (!order.reserved) throw Error('这张单的留货和车辆保留还未实际成立，不能开始检查。');

  switch (c.kind) {
    case 'bike-spin': {
      bike.wheelChecked = true;
      const clear = bike.fenderChecked && config.workingOffsets.includes(bike.offset);
      bike.spinVerified = clear;
      if (!clear) bike.roadVerified = false;
      if (clear) {
        observe('spin-verified', 'bike-spin-verified', '调正挡泥板后再次转轮，周期异响已经消失；还需实际试车。', WORKERS, evidence('bike-adjusted'));
        return '轮子顺畅转动，没有原先的擦碰声。接着试车，再交还验收。';
      }
      observe('wheel-noise', 'bike-wheel-noise', '玩家亲手转轮，听见随轮转重复出现的擦碰异响。');
      return '转一圈，就有一下擦碰声。先检查刹车，别凭声音直接下结论。';
    }
    case 'bike-brake': {
      if (!bike.wheelChecked) throw Error('先亲手转轮，确认实际异响。');
      if (bike.brakeExcluded) return '刹车原因已排除；继续检查挡泥板或复查当前调整结果。';
      bike.brakeExcluded = true;
      observe('brake-excluded', 'bike-brake-excluded', '检查并松开刹车后轮转异响仍在，刹车皮未擦轮，已排除刹车原因。', WORKERS, evidence('bike-wheel-noise'));
      return '刹车皮没有擦轮，异响仍在。再看挡泥板与轮子的间隙。';
    }
    case 'bike-fender': {
      if (!bike.wheelChecked || !bike.brakeExcluded) throw Error('先转轮听声并检查刹车，不能跳过排除步骤。');
      if (bike.fenderChecked) return '这张单已确诊过挡泥板擦轮；调整后重新转轮和试车，不必重新猜原因。';
      bike.fenderChecked = true;
      const guess = s.events.find(e => e.case?.orderId === order.orderId
        && e.case.topic === 'bicycle-noise' && e.case.certainty === 'guess');
      observe('diagnosed', 'bike-diagnosed', '经转轮、排除刹车并检查挡泥板，确诊为挡泥板擦轮，不是刹车故障。', ACCEPTANCE,
        [...evidence('bike-wheel-noise'), ...evidence('bike-brake-excluded')], guess?.id);
      return '露米和启明确认：是挡泥板擦轮，不是刹车。调整间隙后还要转轮复查和试车。';
    }
    case 'bike-adjust': {
      if (!bike.fenderChecked) throw Error('先查明挡泥板擦轮，再动调整件。');
      if (!Number.isSafeInteger(c.amount) || c.amount! < config.offsetMin || c.amount! > config.offsetMax) {
        throw Error('挡泥板调整量须为-2到2之间的整数。');
      }
      bike.offset = c.amount!;
      bike.spinVerified = false;
      bike.roadVerified = false;
      observe('adjusted', 'bike-adjusted', '挡泥板调整量改为 ' + bike.offset + '；尚未复查转轮或试车，不能判定修好。', WORKERS, evidence('bike-diagnosed'));
      return '间隙已调整。重新转轮检查；若仍有异响，就继续调整。';
    }
    case 'bike-road': {
      if (!bike.spinVerified || !config.workingOffsets.includes(bike.offset)) throw Error('先调好间隙，再次转轮确认无异响，才能试车。');
      bike.roadVerified = true;
      observe('road-verified', 'bike-road-verified', '玩家在转轮复查无异响后试车，确认行驶时也不再擦轮。', WORKERS, evidence('bike-spin-verified'));
      return '试车通过，没有再听到擦碰声。交给露米与启明验收后结账。';
    }
    case 'bike-return': {
      if (!bike.wheelChecked || !bike.brakeExcluded || !bike.fenderChecked
        || !bike.spinVerified || !bike.roadVerified || !config.workingOffsets.includes(bike.offset)) {
        throw Error('这辆车还没有完成诊断、调整、转轮复查和试车，不能交还结账。');
      }
      const id = 'bike-wage:' + order.orderId;
      if (s.ledger.some(t => t.id === id)) throw Error('维修单已有工资凭据，不能补发经验；请核对存档。');
      const currency = s.config.currencyMode === 'shared' ? 'common' : s.era;
      p.transact(id, '自行车短班验收工资（临时试验数值）', [
        {account: 'wallet', currency, amount: config.wage},
        {account: 'external', currency, amount: -config.wage},
      ], JSON.stringify([order.orderId, currency, config.wage, config.bikeRepairXp]));
      s.skills.bikeRepair = clamp(s.skills.bikeRepair + config.bikeRepairXp,
        ...s.config.values.player.skills.xpRange as [number, number]);
      bike.paid = true;
      bike.doneBy = 'player';
      const fact = observe('returned', 'bike-returned', '玩家调正挡泥板、转轮复查并试车后交还自行车，露米与启明验收通过，维修工资已结清。', ACCEPTANCE,
        [...evidence('bike-diagnosed'), ...evidence('bike-spin-verified'), ...evidence('bike-road-verified')]);
      for (const resident of ['resident-19', 'resident-08']) {
        p.contact('player', resident, fact.id);
        p.contact(resident, 'player', fact.id);
      }
      return '验收通过，临时工资 ' + config.wage + ' 元入随身钱包，修车经验增加 ' + config.bikeRepairXp + '（试验可调）。';
    }
  }
  return undefined;
}
