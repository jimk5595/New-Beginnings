import React from 'react';
import SpaceWeatherLayout from './SpaceWeatherLayout';
import SpaceWeatherNav from './SpaceWeatherNav';
import SpaceWeatherLayoutTopCurrentSpac_01 from './SpaceWeatherLayoutTopCurrentSpac_01';
import SpaceWeatherLayoutCenterSpaceWea_02 from './SpaceWeatherLayoutCenterSpaceWea_02';
import SpaceWeatherLayoutRightSolarActi_03 from './SpaceWeatherLayoutRightSolarActi_03';
import SpaceWeatherLayoutBottomImpactTi_04 from './SpaceWeatherLayoutBottomImpactTi_04';
import SpaceWeatherEarthImpactSectionPo_05 from './SpaceWeatherEarthImpactSectionPo_05';





const SpaceWeatherView: React.FC = () => {
  return (
    <SpaceWeatherLayout>
      <SpaceWeatherNav />
      <SpaceWeatherLayoutTopCurrentSpac_01 />
      <SpaceWeatherLayoutCenterSpaceWea_02 />
      <SpaceWeatherLayoutRightSolarActi_03 />
      <SpaceWeatherLayoutBottomImpactTi_04 />
      <SpaceWeatherEarthImpactSectionPo_05 />
    </SpaceWeatherLayout>
  );
};
SpaceWeatherView;

SpaceWeatherView;

export default SpaceWeatherView;
