import React from 'react';
import SkymapLayout from './SkymapLayout';
import SkymapNav from './SkymapNav';
import SkymapQwenIsNeverAChat_01 from './SkymapQwenIsNeverAChat_01';
import SkymapPersistentLeftSideba_02 from './SkymapPersistentLeftSideba_02';
import SkymapPremiumDarkThemeDefa_03 from './SkymapPremiumDarkThemeDefa_03';
import SkymapQwenBUsedForQuick_04 from './SkymapQwenBUsedForQuick_04';


const SkymapView: React.FC = () => {
  return (
    <SkymapLayout>
      <SkymapNav />
      <SkymapQwenIsNeverAChat_01 />
      <SkymapPersistentLeftSideba_02 />
      <SkymapPremiumDarkThemeDefa_03 />
      <SkymapQwenBUsedForQuick_04 />
    </SkymapLayout>
  );
};
export default SkymapView;