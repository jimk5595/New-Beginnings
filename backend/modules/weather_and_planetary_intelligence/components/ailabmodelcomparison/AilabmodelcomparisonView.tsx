import React from 'react';
import AilabmodelcomparisonLayout from './AilabmodelcomparisonLayout';
import AilabmodelcomparisonNav from './AilabmodelcomparisonNav';
import AilabmodelcomparisonLayoutModelC_01 from './AilabmodelcomparisonLayoutModelC_01';
import AilabmodelcomparisonLayoutPerson_02 from './AilabmodelcomparisonLayoutPerson_02';
import AilabmodelcomparisonLayoutWhatIf_03 from './AilabmodelcomparisonLayoutWhatIf_03';
import AilabmodelcomparisonLayoutPatter_04 from './AilabmodelcomparisonLayoutPatter_04';
import AilabmodelcomparisonAiButtonWhic_05 from './AilabmodelcomparisonAiButtonWhic_05';
import AilabmodelcomparisonQwenBUsedFor_07 from './AilabmodelcomparisonQwenBUsedFor_07';






const AilabmodelcomparisonView: React.FC = () => {
  return (
    <AilabmodelcomparisonLayout>
      <AilabmodelcomparisonNav />
      <AilabmodelcomparisonLayoutModelC_01 />
      <AilabmodelcomparisonLayoutPerson_02 />
      <AilabmodelcomparisonLayoutWhatIf_03 />
      <AilabmodelcomparisonLayoutPatter_04 />
      <AilabmodelcomparisonAiButtonWhic_05 />
      <AilabmodelcomparisonQwenBUsedFor_07 />
    </AilabmodelcomparisonLayout>
  );
};
export default AilabmodelcomparisonView;