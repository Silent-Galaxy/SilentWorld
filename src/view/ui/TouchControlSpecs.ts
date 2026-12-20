import type { TouchControlId } from '../../core/GameSettingsDefaults.ts';
import type { LocaleDict } from '../../language/localesTypes.ts';
import type { WorldSnapshot } from '../../model/world/WorldModel.ts';

export type TouchUiMode = 'foot' | 'fly' | 'car' | 'horse' | 'heli';
export type TouchButtonKind =
  | 'jumpHold'
  | 'crouchToggle'
  | 'sprintToggle'
  | 'descendHold'
  | 'gasHold'
  | 'brakeHold'
  | 'action';

export interface TouchControlSpec {
  readonly visible: boolean;
  readonly icon: string;
  readonly label: string;
  readonly kind: TouchButtonKind;
  readonly variant: 'default' | 'primary' | 'gas' | 'brake';
}

export function resolveTouchUiMode(snap: WorldSnapshot): TouchUiMode {
  if (snap.mountKind === 'foot' && snap.flying) return 'fly';
  return snap.mountKind;
}

export function getTouchControlSpec(
  id: Exclude<TouchControlId, 'joystick'>,
  mode: TouchUiMode,
  snap: WorldSnapshot,
  t: LocaleDict,
  editing: boolean
): TouchControlSpec {
  if (editing) {
    const icons: Record<Exclude<TouchControlId, 'joystick'>, string> = {
      jump: '⬆', crouch: '⬇', sprint: '⚡', interact: 'E', camera: '🎥', fly: '🪽', lights: '💡'
    };
    return {
      visible: true,
      icon: icons[id],
      label: t.touchLabels[id],
      kind: 'action',
      variant: id === 'jump' ? 'primary' : 'default'
    };
  }

  if (id === 'camera') return { visible: true, icon: '🎥', label: t.touchLabels.camera, kind: 'action', variant: 'default' };
  if (id === 'lights') {
    if (mode === 'horse') return { visible: true, icon: '🐎', label: t.modeRide === 'سوار بر اسب' ? 'تک‌چرخ' : 'Rear', kind: 'action', variant: 'default' };
    if (mode === 'foot' && snap.nearFeedHorse) return { visible: true, icon: '🥕', label: t.modeRide === 'سوار بر اسب' ? 'غذا دادن' : 'Feed', kind: 'action', variant: 'primary' };
    const show = mode === 'car' || mode === 'heli';
    return { visible: show, icon: '💡', label: t.touchLabels.lights, kind: 'action', variant: 'default' };
  }
  if (id === 'fly') {
    if (mode === 'fly') return { visible: true, icon: '🦶', label: t.touchModeLabels.land, kind: 'action', variant: 'default' };
    return { visible: mode === 'foot', icon: '🪽', label: t.touchLabels.fly, kind: 'action', variant: 'default' };
  }
  if (id === 'interact') {
    if (mode === 'car' || mode === 'heli') return { visible: true, icon: '🚪', label: t.touchModeLabels.exit, kind: 'action', variant: 'primary' };
    if (mode === 'horse') return { visible: true, icon: '🚪', label: t.touchModeLabels.dismount, kind: 'action', variant: 'primary' };
    const canAct = mode === 'foot' && Boolean(snap.nearbyMountLabel || snap.nearWardrobe);
    return { visible: canAct, icon: 'E', label: t.touchLabels.interact, kind: 'action', variant: 'primary' };
  }

  if (mode === 'car') {
    if (id === 'sprint') return { visible: true, icon: '🔼', label: t.touchModeLabels.gas, kind: 'gasHold', variant: 'gas' };
    if (id === 'crouch') return { visible: true, icon: '🛑', label: t.touchModeLabels.brake, kind: 'brakeHold', variant: 'brake' };
    return { visible: true, icon: '🅿', label: t.touchModeLabels.handbrake, kind: 'jumpHold', variant: 'default' };
  }
  if (mode === 'heli') {
    if (id === 'jump') return { visible: true, icon: '⬆', label: t.touchModeLabels.ascend, kind: 'jumpHold', variant: 'primary' };
    if (id === 'crouch') return { visible: true, icon: '⬇', label: t.touchModeLabels.descend, kind: 'descendHold', variant: 'default' };
    return { visible: true, icon: '🚀', label: t.touchModeLabels.boost, kind: 'sprintToggle', variant: 'default' };
  }
  if (mode === 'horse') {
    if (id === 'jump') return { visible: true, icon: '⬆', label: t.touchLabels.jump, kind: 'jumpHold', variant: 'primary' };
    if (id === 'sprint') return { visible: true, icon: '⚡', label: t.touchModeLabels.gallop, kind: 'sprintToggle', variant: 'default' };
    return { visible: false, icon: '', label: '', kind: 'action', variant: 'default' };
  }
  if (mode === 'fly') {
    if (id === 'jump') return { visible: true, icon: '⬆', label: t.touchModeLabels.ascend, kind: 'jumpHold', variant: 'primary' };
    if (id === 'crouch') return { visible: true, icon: '⬇', label: t.touchModeLabels.descend, kind: 'descendHold', variant: 'default' };
    return { visible: true, icon: '🚀', label: t.touchModeLabels.boost, kind: 'sprintToggle', variant: 'default' };
  }

  if (id === 'jump') return { visible: true, icon: '⬆', label: t.touchLabels.jump, kind: 'jumpHold', variant: 'primary' };
  if (id === 'crouch') return { visible: true, icon: '⬇', label: t.touchLabels.crouch, kind: 'crouchToggle', variant: 'default' };
  return { visible: true, icon: '⚡', label: t.touchLabels.sprint, kind: 'sprintToggle', variant: 'default' };
}
