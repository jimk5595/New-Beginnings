import React from 'react';
import WeatherLayout from './WeatherLayout';
import WeatherNav from './WeatherNav';
import WeatherLayoutTopSectionCurr_01 from './WeatherLayoutTopSectionCurr_01';
import WeatherLayoutSecondSectionT_02 from './WeatherLayoutSecondSectionT_02';
import WeatherLayoutThirdSectionRa_03 from './WeatherLayoutThirdSectionRa_03';
import WeatherLayoutFourthSectionH_04 from './WeatherLayoutFourthSectionH_04';
import WeatherLayoutFifthSectionDa_05 from './WeatherLayoutFifthSectionDa_05';
import WeatherLayoutSixthSectionSe_06 from './WeatherLayoutSixthSectionSe_06';
import WeatherAiButtonExplainToday_07 from './WeatherAiButtonExplainToday_07';
import WeatherQwenIsNeverAChat_08 from './WeatherQwenIsNeverAChat_08';
import WeatherPersistentLeftSideba_09 from './WeatherPersistentLeftSideba_09';
import WeatherPremiumDarkThemeDefa_10 from './WeatherPremiumDarkThemeDefa_10';
import WeatherQwenBUsedForQuick_11 from './WeatherQwenBUsedForQuick_11';


const WeatherView: React.FC = () => {
  return (
    <WeatherLayout>
      <WeatherNav />
      <WeatherLayoutTopSectionCurr_01 />
      <WeatherLayoutSecondSectionT_02 />
      <WeatherLayoutThirdSectionRa_03 />
      <WeatherLayoutFourthSectionH_04 />
      <WeatherLayoutFifthSectionDa_05 />
      <WeatherLayoutSixthSectionSe_06 />
      <WeatherAiButtonExplainToday_07 />
      <WeatherQwenIsNeverAChat_08 />
      <WeatherPersistentLeftSideba_09 />
      <WeatherPremiumDarkThemeDefa_10 />
      <WeatherQwenBUsedForQuick_11 />
    </WeatherLayout>
  );
};
export default WeatherView;