import React from 'react';
import SpaceweatherLayout from './SpaceweatherLayout';
import SpaceweatherNav from './SpaceweatherNav';
import SpaceweatherQwenIsNeverAChat_01 from './SpaceweatherQwenIsNeverAChat_01';
import SpaceweatherPersistentLeftSideba_02 from './SpaceweatherPersistentLeftSideba_02';
import SpaceweatherPremiumDarkThemeDefa_03 from './SpaceweatherPremiumDarkThemeDefa_03';
import SpaceweatherQwenBUsedForQuick_04 from './SpaceweatherQwenBUsedForQuick_04';


const SpaceweatherView: React.FC = () => {
  return (
    <SpaceweatherLayout>
      <SpaceweatherNav />
      <SpaceweatherQwenIsNeverAChat_01 />
      <SpaceweatherPersistentLeftSideba_02 />
      <SpaceweatherPremiumDarkThemeDefa_03 />
      <SpaceweatherQwenBUsedForQuick_04 />
    </SpaceweatherLayout>
  );
};
export default SpaceweatherView;