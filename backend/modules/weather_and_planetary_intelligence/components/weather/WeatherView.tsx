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
import WeatherQwenBUsedForQuick_09 from './WeatherQwenBUsedForQuick_09';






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
      <WeatherQwenBUsedForQuick_09 />
    </WeatherLayout>
  );
};
export default WeatherView;