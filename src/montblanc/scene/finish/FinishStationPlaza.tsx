import { useMemo } from 'react';
import { getFinishPlazaFrame } from './finishLayout';
import { FinishArchAndProps } from './FinishArchAndProps';
import { FinishChristmasTree } from './FinishChristmasTree';
import { FinishLodgeAndSupply } from './FinishLodgeAndSupply';
import { FinishStrollingCrowd } from './FinishStrollingCrowd';
import { FinishCelebrationFX } from './FinishCelebrationFX';

/**
 * Relaxed, natural Christmas ski-base finish station at 2,600m:
 * - Modest snow-capped timber FINISH arch, 2600M signpost, ski rack, lanterns & warm festoon strand
 * - Snow Courtyard-style Hero Christmas Spruce with gift cluster and wooden bench
 * - Single-story dark-cedar station & hot-drink supply cabin with stone fire pit & round tables
 * - Candid strolling & resting alpine visitors
 * - Celebratory fireworks, arch spark fountains & festive confetti upon crossing the finish line
 */
export function FinishStationPlaza() {
  const frame = useMemo(() => getFinishPlazaFrame(), []);

  return (
    <group>
      <FinishArchAndProps frame={frame} />
      <FinishChristmasTree frame={frame} />
      <FinishLodgeAndSupply frame={frame} />
      <FinishStrollingCrowd frame={frame} />
      <FinishCelebrationFX frame={frame} />
    </group>
  );
}
