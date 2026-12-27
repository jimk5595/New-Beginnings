import React from 'react';
import SpaceweatherLayout from './SpaceweatherLayout';
import SpaceweatherNav from './SpaceweatherNav';
import SpaceweatherLayoutTopCurrentSpac_01 from './SpaceweatherLayoutTopCurrentSpac_01';
import SpaceweatherLayoutCenterSpaceWea_02 from './SpaceweatherLayoutCenterSpaceWea_02';
import SpaceweatherLayoutRightSolarActi_03 from './SpaceweatherLayoutRightSolarActi_03';
import SpaceweatherLayoutBottomImpactTi_04 from './SpaceweatherLayoutBottomImpactTi_04';
import SpaceweatherEarthImpactSectionPo_05 from './SpaceweatherEarthImpactSectionPo_05';
import SpaceweatherAiButtonSpaceWeather_06 from './SpaceweatherAiButtonSpaceWeather_06';
import SpaceweatherQwenBUsedForQuick_08 from './SpaceweatherQwenBUsedForQuick_08';






const SpaceweatherView: React.FC = () => {
  return (
    <SpaceweatherLayout>
      <SpaceweatherNav />
      <SpaceweatherLayoutTopCurrentSpac_01 />
      <SpaceweatherLayoutCenterSpaceWea_02 />
      <SpaceweatherLayoutRightSolarActi_03 />
      <SpaceweatherLayoutBottomImpactTi_04 />
      <SpaceweatherEarthImpactSectionPo_05 />
      <SpaceweatherAiButtonSpaceWeather_06 />
      <SpaceweatherQwenBUsedForQuick_08 />
    </SpaceweatherLayout>
  );
};
export default SpaceweatherView;