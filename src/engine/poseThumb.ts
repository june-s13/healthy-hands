/**
 * Small "reached vs goal" drawing for one pose: the target pose as a faint outline,
 * with the person's best saved position drawn solid on top.
 */
import { alignHand, type PoseDef, type PoseResult } from './handPose';
import { drawGuideHand, guideLandmarks, VIEW_SIDE } from './guideHand';

export interface ThumbColors {
  line: string;
  ghost: string;
  pain: string;
  fill: string;
}

export const STATUS_WORD: Record<PoseResult['status'], string> = {
  matched: 'Done',
  partial: 'Partly',
  skipped: 'Not done',
  painful: 'Too painful',
};

const THUMB_FRONT = new Set(['fist', 'straightFist', 'oppose']);

export function drawPoseThumb(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  o: { pose: PoseDef; side: 'right' | 'left'; result?: PoseResult; neutralPitch?: number; colors: ThumbColors }
) {
  const { pose, side, result, colors } = o;
  const view = {
    mirror: true,
    yaw: pose.id.startsWith('wrist') ? VIEW_SIDE : undefined,
    thumbFront: THUMB_FRONT.has(pose.id),
    zoom: 0.27,
  };
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = colors.fill;
  ctx.fillRect(0, 0, w, h);

  const status = result?.status;
  const reachedSome = status === 'matched' || status === 'partial';
  const goal = guideLandmarks(pose.guide, side, pose.guide.oppose ? 3 : null);

  // Sessions saved before positions were recorded: a done pose shows the goal as reached.
  if (!result?.shape && status === 'matched') {
    drawGuideHand(ctx, goal, w, h, { ...view, keep: true, stroke: colors.line, fill: colors.fill });
    return;
  }

  ctx.save();
  if (status !== 'painful') ctx.globalAlpha = 0.5;
  drawGuideHand(ctx, goal, w, h, { ...view, keep: true, stroke: status === 'painful' ? colors.pain : colors.ghost, fill: colors.fill });
  ctx.restore();

  if (result?.shape && reachedSome) {
    const reached = alignHand(result.shape, side, o.neutralPitch ?? 0);
    drawGuideHand(ctx, reached, w, h, { ...view, keep: true, stroke: colors.line, fill: colors.fill });
  }
}
