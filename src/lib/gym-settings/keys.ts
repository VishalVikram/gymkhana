/** Gym-scoped Setting keys (suffix `:gymId`). */

export function memberCodePrefixKey(gymId: string) {
  return `member_code_prefix:${gymId}`;
}

export function memberCodeSequenceKey(gymId: string) {
  return `member_code_sequence:${gymId}`;
}

export function billCodePrefixKey(gymId: string) {
  return `bill_code_prefix:${gymId}`;
}

export function billCodeSequenceKey(gymId: string) {
  return `bill_code_sequence:${gymId}`;
}

export function chargeAdmissionFeeKey(gymId: string) {
  return `charge_admission_fee:${gymId}`;
}

export function chargeTaxPercentKey(gymId: string) {
  return `charge_tax_percent:${gymId}`;
}

export function chargeDiscountPresetsKey(gymId: string) {
  return `charge_discount_presets:${gymId}`;
}

/** Hours a member may stay after their first entry of the day. 0 turns the rule off. */
export function accessWindowHoursKey(gymId: string) {
  return `access_window_hours:${gymId}`;
}

/** Minutes a member may stay after their first entry of the day. Wins over the hours key. 0 turns the rule off. */
export function accessWindowMinutesKey(gymId: string) {
  return `access_window_minutes:${gymId}`;
}

/** "true" (default) sends the member's workout card when their visit limit ends. */
export function visitEndCardKey(gymId: string) {
  return `visit_end_send_card:${gymId}`;
}

export const DEFAULT_MEMBER_PREFIX = "MEM-";
export const DEFAULT_BILL_PREFIX = "GK-";
