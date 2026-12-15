import { useState } from "react";
import { Card, message, Radio, Space, Typography } from "antd";
import { CheckCircleFilled, GlobalOutlined } from "@ant-design/icons";
import MainPage from "../../component/layout/MainPage";
import "./LanguagePage.css";

const languageOptions = [
  { value: "km", nativeName: "ភាសាខ្មែរ", englishName: "Khmer" },
  { value: "en", nativeName: "English", englishName: "English" },
];

const getSavedLanguage = () => {
  const savedLanguage = window.localStorage.getItem("app_language");
  return languageOptions.some((language) => language.value === savedLanguage)
    ? savedLanguage
    : "en";
};

function LanguagePage() {
  const [selectedLanguage, setSelectedLanguage] = useState(getSavedLanguage);

  const selectLanguage = (language) => {
    try {
      window.localStorage.setItem("app_language", language);
    } catch (error) {
      console.error("Could not save language preference:", error);
      message.error("Could not save your language preference.");
      return;
    }

    setSelectedLanguage(language);
    message.success(
      language === "km"
        ? "បានរក្សាទុកជម្រើសភាសាខ្មែរ។"
        : "English language preference saved."
    );
  };

  return (
    <MainPage>
      <section className="language-page">
        <div className="language-page-heading">
          <span className="language-page-icon">
            <GlobalOutlined />
          </span>
          <div>
            <Typography.Title level={3}>Language / ភាសា</Typography.Title>
            <Typography.Paragraph>
              Choose the language you prefer. / ជ្រើសរើសភាសាដែលអ្នកចង់ប្រើ។
            </Typography.Paragraph>
          </div>
        </div>

        <Radio.Group
          className="language-options"
          value={selectedLanguage}
          onChange={(event) => selectLanguage(event.target.value)}
          aria-label="Choose language"
        >
          {languageOptions.map((language) => {
            const isSelected = selectedLanguage === language.value;
            return (
              <Card
                key={language.value}
                className={`language-option${isSelected ? " language-option-selected" : ""}`}
                hoverable
                onClick={(event) => {
                  if (!event.target.closest(".ant-radio-wrapper")) {
                    selectLanguage(language.value);
                  }
                }}
              >
                <Space align="start" size={14}>
                  <Radio value={language.value} />
                  <div className="language-option-copy">
                    <Typography.Title level={5}>
                      {language.nativeName}
                    </Typography.Title>
                    <Typography.Text type="secondary">
                      {language.englishName}
                    </Typography.Text>
                  </div>
                  {isSelected && (
                    <CheckCircleFilled className="language-option-check" />
                  )}
                </Space>
              </Card>
            );
          })}
        </Radio.Group>

        <Typography.Text className="language-page-note" type="secondary">
          Your preference is saved on this device. / ជម្រើសនេះត្រូវបានរក្សាទុកក្នុងឧបករណ៍នេះ។
        </Typography.Text>
      </section>
    </MainPage>
  );
}

export default LanguagePage;