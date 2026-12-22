import React from 'react';
import HazardsLayout from './HazardsLayout';
import HazardsNav from './HazardsNav';
import HazardsQwenIsNeverAChat_01 from './HazardsQwenIsNeverAChat_01';
import HazardsPersistentLeftSideba_02 from './HazardsPersistentLeftSideba_02';
import HazardsPremiumDarkThemeDefa_03 from './HazardsPremiumDarkThemeDefa_03';
import HazardsQwenBUsedForQuick_04 from './HazardsQwenBUsedForQuick_04';


const HazardsView: React.FC = () => {
  return (
    <HazardsLayout>
      <HazardsNav />
      <HazardsQwenIsNeverAChat_01 />
      <HazardsPersistentLeftSideba_02 />
      <HazardsPremiumDarkThemeDefa_03 />
      <HazardsQwenBUsedForQuick_04 />
    </HazardsLayout>
  );
};
export default HazardsView;