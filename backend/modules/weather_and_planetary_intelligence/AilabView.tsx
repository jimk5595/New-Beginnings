import React from 'react';
import AilabLayout from './AilabLayout';
import AilabNav from './AilabNav';
import AilabQwenIsNeverAChat_01 from './AilabQwenIsNeverAChat_01';
import AilabPersistentLeftSideba_02 from './AilabPersistentLeftSideba_02';
import AilabPremiumDarkThemeDefa_03 from './AilabPremiumDarkThemeDefa_03';
import AilabQwenBUsedForQuick_04 from './AilabQwenBUsedForQuick_04';


const AilabView: React.FC = () => {
  return (
    <AilabLayout>
      <AilabNav />
      <AilabQwenIsNeverAChat_01 />
      <AilabPersistentLeftSideba_02 />
      <AilabPremiumDarkThemeDefa_03 />
      <AilabQwenBUsedForQuick_04 />
    </AilabLayout>
  );
};
export default AilabView;