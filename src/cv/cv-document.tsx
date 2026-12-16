import {
  Document,
  Font,
  Link,
  Page,
  StyleSheet,
  Text,
  View,
} from "@react-pdf/renderer";
import { siteConfig } from "@/config/site";
import { cvEducation, cvHeader, cvSkills } from "./cv-bank";
import { type CvPlan, resolvePlan } from "./cv-plan";

// Words wrap whole; the default breaks long words with hyphens, which reads badly on a CV.
Font.registerHyphenationCallback((word) => [word]);

const INK = "#000000";
const MUTED = "#444444";

const styles = StyleSheet.create({
  page: {
    fontFamily: "Helvetica",
    fontSize: 9.5,
    lineHeight: 1.35,
    color: INK,
    backgroundColor: "#ffffff",
    paddingTop: 40,
    paddingBottom: 40,
    paddingHorizontal: 44,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  name: { fontFamily: "Helvetica-Bold", fontSize: 22, lineHeight: 1.1 },
  title: { fontSize: 11, marginTop: 4 },
  contact: { flexDirection: "row", marginTop: 6, color: MUTED },
  contactItem: { color: MUTED, textDecoration: "none", marginRight: 12 },
  headerRule: { borderBottomWidth: 1.5, borderBottomColor: INK, marginTop: 10 },
  section: { marginTop: 12 },
  sectionTitle: {
    fontFamily: "Helvetica-Bold",
    fontSize: 9,
    letterSpacing: 1,
    textTransform: "uppercase",
    paddingBottom: 3,
    borderBottomWidth: 0.75,
    borderBottomColor: INK,
    marginBottom: 6,
  },
  role: { marginBottom: 8 },
  roleHeading: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  roleName: { fontFamily: "Helvetica-Bold", flexShrink: 1 },
  period: { color: MUTED, marginLeft: 12 },
  roleTitle: { color: MUTED, marginBottom: 3 },
  bullet: { flexDirection: "row", marginTop: 2 },
  bulletMark: {
    width: 3,
    height: 3,
    backgroundColor: INK,
    marginTop: 5,
    marginRight: 7,
  },
  bulletText: { flex: 1 },
  skillRow: { flexDirection: "row", marginTop: 2 },
  skillLabel: { width: 118, fontFamily: "Helvetica-Bold" },
  skillItems: { flex: 1 },
  educationRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 2,
  },
});

function CvBullet({ text }: { text: string }) {
  return (
    <View style={styles.bullet} wrap={false}>
      <View style={styles.bulletMark} />
      <Text style={styles.bulletText}>{text}</Text>
    </View>
  );
}

export function CvDocument({ summary, lineIds }: CvPlan) {
  const resolved = resolvePlan({ summary, lineIds });
  return (
    <Document
      title={`${cvHeader.name} CV`}
      author={cvHeader.name}
      subject="Curriculum vitae"
    >
      <Page size="A4" style={styles.page}>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.name}>{cvHeader.name}</Text>
            <Text style={styles.title}>{cvHeader.title}</Text>
            <View style={styles.contact}>
              <Text style={styles.contactItem}>{cvHeader.location}</Text>
              <Link
                src={`mailto:${siteConfig.contactEmail}`}
                style={styles.contactItem}
              >
                {siteConfig.contactEmail}
              </Link>
              <Link src={siteConfig.linkedinUrl} style={styles.contactItem}>
                {siteConfig.linkedinUrl.replace(/^https:\/\/(www\.)?/, "")}
              </Link>
            </View>
          </View>
        </View>
        <View style={styles.headerRule} />

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Summary</Text>
          <Text>{resolved.summary}</Text>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Experience</Text>
          {resolved.roles.map(({ role, lines }) => (
            <View key={role.id} style={styles.role}>
              <View wrap={false}>
                <View style={styles.roleHeading}>
                  <Text style={styles.roleName}>{role.organisation}</Text>
                  <Text style={styles.period}>{role.period}</Text>
                </View>
                <Text style={styles.roleTitle}>{role.title}</Text>
                <CvBullet text={lines[0]?.text ?? ""} />
              </View>
              {lines.slice(1).map((line) => (
                <CvBullet key={line.id} text={line.text} />
              ))}
            </View>
          ))}
        </View>

        <View style={styles.section} wrap={false}>
          <Text style={styles.sectionTitle}>Skills</Text>
          {cvSkills.map((group) => (
            <View key={group.label} style={styles.skillRow}>
              <Text style={styles.skillLabel}>{group.label}</Text>
              <Text style={styles.skillItems}>{group.items}</Text>
            </View>
          ))}
        </View>

        <View style={styles.section} wrap={false}>
          <Text style={styles.sectionTitle}>Education</Text>
          {cvEducation.map((item) => (
            <View key={item.title} style={styles.educationRow}>
              <Text>{item.title}</Text>
              <Text style={styles.period}>{item.detail}</Text>
            </View>
          ))}
        </View>
      </Page>
    </Document>
  );
}
