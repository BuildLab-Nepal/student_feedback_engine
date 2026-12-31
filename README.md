<div align="center">

<img src="https://capsule-render.vercel.app/api?type=waving&color=0:C8102E,100:161B22&height=240&section=header&text=Student%20Feedback%20Engine&fontSize=42&fontColor=FFFFFF&animation=fadeIn&fontAlignY=36&desc=Better%20Feedback.%20Better%20Education.&descAlignY=58&descSize=20" width="100%" alt="Student Feedback Engine"/>

<a href="https://github.com/BuildLab-Nepal">
<img src="https://img.shields.io/badge/A_PRODUCT_BY-BUILDLAB_NEPAL-C8102E?style=for-the-badge" alt="BuildLab Nepal"/>
</a>

<br/><br/>

<img src="https://readme-typing-svg.demolab.com?font=Fira+Code&weight=500&size=20&pause=1800&color=C8102E&center=true&vCenter=true&width=700&lines=Turning+student+voices+into+insights.;Empowering+academic+excellence.;Open+Source.+Self-Hosted.+Education+Technology." alt="Turning student voices into insights."/>

**An open-source, self-hosted student feedback platform
for educational institutions.**

Collect structured feedback, evaluate teaching performance
and generate meaningful academic insights.

<br/>

[![CI](https://github.com/BuildLab-Nepal/student_feedback_engine_only/actions/workflows/ci.yml/badge.svg)](https://github.com/BuildLab-Nepal/student_feedback_engine_only/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/License-Apache_2.0-blue)](LICENSE)
[![PRs Welcome](https://img.shields.io/badge/PRs-Welcome-brightgreen)](CONTRIBUTING.md)
![Self Hosted](https://img.shields.io/badge/Self-Hosted-C8102E)
![EdTech](https://img.shields.io/badge/Industry-EdTech-7952B3)

<br/>

[**Features**](#core-features) ·
[**Workflow**](#how-it-works) ·
[**Quick Start**](#quick-start-with-docker) ·
[**Configuration**](#configuration) ·
[**Contributing**](#contributing)

<br/><br/>

<table>
<tr>
<td width="33%" align="center">
<h1>18</h1>
<b>Feedback Statements</b>
</td>
<td width="33%" align="center">
<h1>100</h1>
<b>Maximum Score</b>
</td>
<td width="33%" align="center">
<h1>04</h1>
<b>Core Capabilities</b>
</td>
</tr>
</table>

</div>

---

## Overview

**Student Feedback Engine** is a self-hosted academic
feedback management platform developed by
[BuildLab Nepal](https://github.com/BuildLab-Nepal).

The platform enables educational institutions to
collect structured student feedback, manage evaluation
rounds and generate scored reports.

Students evaluate only the teachers assigned to
their own section, while administrators manage
academic data and analyze feedback results.

---

## Why Student Feedback Engine?

<table>
<tr>
<td width="50%" valign="top">

<h3>01 / Relevant Feedback</h3>

![Academic](https://img.shields.io/badge/SECTION_BASED-C8102E?style=flat-square)

Students evaluate only the teachers
assigned to their respective sections.

</td>
<td width="50%" valign="top">

<h3>02 / Structured Evaluation</h3>

![Scoring](https://img.shields.io/badge/SCORED_FEEDBACK-2563EB?style=flat-square)

Standardized feedback statements,
overall ratings and scored responses
out of 100.

</td>
</tr>

<tr>
<td width="50%" valign="top">

<h3>03 / Meaningful Insights</h3>

![Analytics](https://img.shields.io/badge/ACADEMIC_ANALYTICS-238636?style=flat-square)

Analyze teacher performance through
feedback averages and Excel reports.

</td>
<td width="50%" valign="top">

<h3>04 / Own Your Data</h3>

![Privacy](https://img.shields.io/badge/SELF_HOSTED-161B22?style=flat-square)

Host the feedback platform on your
own infrastructure.

</td>
</tr>
</table>

---

## Core Features

### Everything needed for structured academic feedback.

<table>
<tr>
<td width="50%" valign="top">

<h3>💬 Student Feedback</h3>

![Feedback](https://img.shields.io/badge/EVALUATION-C8102E?style=flat-square)

- 18 structured feedback statements
- Statement ratings from 1 to 5
- Overall rating from 1 to 10
- Two optional written comments
- Response scores out of 100
- Section-based teacher evaluation

</td>
<td width="50%" valign="top">

<h3>📅 Feedback Rounds</h3>

![Management](https://img.shields.io/badge/ROUND_MANAGEMENT-7952B3?style=flat-square)

- Semester-based feedback rounds
- Open and close feedback collection
- Schedule feedback rounds
- Manage feedback availability

</td>
</tr>

<tr>
<td width="50%" valign="top">

<h3>🎓 Academic Management</h3>

![Academic](https://img.shields.io/badge/ACADEMIC_OPERATIONS-0891B2?style=flat-square)

- Student management
- Faculty management
- Module management
- Section management
- Teaching assignments
- CSV and Excel imports

</td>
<td width="50%" valign="top">

<h3>📊 Analytics and Reports</h3>

![Reports](https://img.shields.io/badge/REPORTING-238636?style=flat-square)

- Teacher-wise feedback averages
- Assignment-wise feedback averages
- Question-wise feedback averages
- Scored feedback results
- Excel report export

</td>
</tr>
</table>

---

## Feedback Structure

<div align="center">

<table>
<tr>
<td width="25%" align="center">
<h2>18</h2>
<b>Statements</b>
<br/>
<sub>Rated from 1 to 5</sub>
</td>
<td width="25%" align="center">
<h2>01</h2>
<b>Overall Rating</b>
<br/>
<sub>Rated from 1 to 10</sub>
</td>
<td width="25%" align="center">
<h2>02</h2>
<b>Comments</b>
<br/>
<sub>Optional responses</sub>
</td>
<td width="25%" align="center">
<h2>100</h2>
<b>Total Score</b>
<br/>
<sub>Maximum score</sub>
</td>
</tr>
</table>

</div>

Each submitted response is scored out of 100,
providing a standardized basis for academic
feedback analysis.

---

## How It Works

```mermaid
flowchart TD
    A["Academic Setup"] --> B["Manage Students, Faculty and Modules"]
    B --> C["Manage Sections and Teaching Assignments"]
    C --> D["Open or Schedule Feedback Round"]
    D --> E["Student Sign-in"]
    E --> F["View Assigned Teachers"]
    F --> G["Complete Feedback Form"]
    G --> H["Store Response and Score"]
    H --> I["Administrator Analysis"]
    I --> J["Teacher-wise Reports"]
    I --> K["Assignment-wise Reports"]
    I --> L["Question-wise Reports"]
    J --> M["Excel Export"]
    K --> M
    L --> M

    classDef admin fill:#C8102E,stroke:#E94365,color:#fff
    classDef student fill:#1E3A5F,stroke:#60A5FA,color:#fff
    classDef reports fill:#164E3A,stroke:#238636,color:#fff

    class A,B,C,D,I admin
    class E,F,G,H student
    class J,K,L,M reports
```

---

## User Workspaces

<table>
<tr>
<td width="50%" valign="top">

<h3>🎓 Student Workspace</h3>

A focused interface for completing
academic feedback.

- Sign in as a student
- View assigned teachers
- Rate feedback statements
- Submit an overall rating
- Provide optional comments

<b>Access URL</b>

<code>http://localhost:3000</code>

</td>
<td width="50%" valign="top">

<h3>⚙️ Administrator Workspace</h3>

A centralized workspace for managing
the feedback process.

- Manage academic records
- Manage teaching assignments
- Configure feedback rounds
- Review feedback results
- Export Excel reports

<b>Access URL</b>

<code>http://localhost:3000/adminfeedback</code>

</td>
</tr>
</table>

---

## Quick Start with Docker

<div align="center">

![Docker](https://img.shields.io/badge/DEPLOY_WITH_DOCKER-2496ED?style=for-the-badge&logo=docker&logoColor=white)

Get the Student Feedback Engine running
on your own infrastructure.

</div>

### Prerequisites

Install [Docker](https://docs.docker.com/get-docker/)
with Docker Compose support.

### 01. Clone the Repository

```bash
git clone https://github.com/BuildLab-Nepal/student_feedback_engine_only.git
cd student_feedback_engine_only
```

### 02. Configure the Environment

```bash
cp .env.example .env
```

Open the `.env` file and replace
the placeholder configuration values.

### 03. Optional Sample Data

<details>
<summary><b>Try the application with fictional academic data</b></summary>

<br/>

Set the following variable before
starting the application for the first time:

```env
LOAD_SAMPLE_DATA="1"
```

This loads sample teachers and modules
for demonstration purposes into an empty
Docker database.

</details>

### 04. Start the Application

```bash
docker compose up -d --build
```

### 05. Access the Workspaces

| Workspace | URL |
| :--- | :--- |
| Student Portal | [localhost:3000](http://localhost:3000) |
| Admin Portal | [localhost:3000/adminfeedback](http://localhost:3000/adminfeedback) |

Sign in to the administrator workspace
using your configured `ADMIN_EMAIL`
and `ADMIN_PASSWORD`.

> [!IMPORTANT]
> Production mode uses secure cookies.
> Except on localhost, authentication requires HTTPS.

---

## Run Without Docker

<div align="center">

![Node.js](https://img.shields.io/badge/Node.js-20+-339933?style=for-the-badge&logo=node.js&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Database-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-ORM-2D3748?style=for-the-badge&logo=prisma&logoColor=white)

</div>

### Requirements

- Node.js 20 or newer
- Node.js 22.18 or newer for running tests
- PostgreSQL database

### 01. Configure the Database

Create a PostgreSQL database and copy
the environment configuration file:

```bash
cp .env.example .env
```

Set `DATABASE_URL` in your `.env` file
to your database connection string.

### 02. Install and Start

```bash
npm ci
npx prisma generate
npx prisma migrate deploy
npm run dev
```

### 03. Import Sample Data

<details>
<summary><b>Load fictional academic records for local testing</b></summary>

<br/>

Import teaching assignments:

```bash
npm run import:feedback-form -- samples/teaching_assignments.xlsx
```

Import sample students:

```bash
npm run import:students -- samples/students.csv
```

> [!WARNING]
> Sample passwords are publicly available.
> Never import `samples/students.csv`
> into a real installation.

</details>

> [!NOTE]
> New semesters start with feedback closed.
> Open a feedback round in the administrator
> workspace before students can respond.

---

## Configuration

All environment settings are managed
through the `.env` file.

| Environment Variable | Purpose |
| :--- | :--- |
| `POSTGRES_DB` | PostgreSQL database created by Docker Compose |
| `POSTGRES_USER` | PostgreSQL database user |
| `POSTGRES_PASSWORD` | PostgreSQL database password |
| `DATABASE_URL` | Database connection for installations without Docker |
| `SESSION_SECRET` | Signs login sessions. Required in production |
| `ADMIN_EMAIL` | Administrator email address |
| `ADMIN_PASSWORD` | Administrator password |
| `STUDENT_EMAIL_DOMAINS` | Comma-separated allowed student email domains. Empty allows any domain |
| `LOAD_SAMPLE_DATA` | Set to `1` to load sample teachers into an empty Docker database |
| `APP_PORT` | Local Docker Compose port. Default: `3000` |

---

## Institution Branding

Customize the platform to match your
college or educational institution.

<table>
<tr>
<td width="33%" align="center">

<h3>🏫</h3>

<b>Institution Name</b>

</td>
<td width="33%" align="center">

<h3>🎨</h3>

<b>Logo Initials</b>

</td>
<td width="33%" align="center">

<h3>📧</h3>

<b>Support Contact</b>

</td>
</tr>
</table>

Update your institution's branding in:

[`src/lib/branding.ts`](src/lib/branding.ts)

Rebuild the application after making
branding changes.

---

## Technology Stack

<div align="center">

### Application

![Next.js](https://img.shields.io/badge/Next.js-14-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React-18-087EA4?style=for-the-badge&logo=react&logoColor=white)

### Database and ORM

![Prisma](https://img.shields.io/badge/Prisma-6-2D3748?style=for-the-badge&logo=prisma&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)

### Infrastructure

![Docker](https://img.shields.io/badge/Docker-2496ED?style=for-the-badge&logo=docker&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-20+-339933?style=for-the-badge&logo=node.js&logoColor=white)

</div>

| Layer | Technology |
| :--- | :--- |
| Application Framework | Next.js 14 |
| User Interface | React 18 |
| ORM | Prisma 6 |
| Database | PostgreSQL 16 |
| Runtime | Node.js |
| Deployment | Docker and Docker Compose |

---

## Data Privacy and Transparency

> [!IMPORTANT]
> **Student feedback responses are not anonymous.**

Each feedback submission is stored with
the student's identity.

This allows the institution to:

- Prevent duplicate submissions.
- Identify students who have responded.
- Manage feedback participation.

Administrators can see student identities
associated with feedback submissions.

Educational institutions must inform
students about this before collecting
their feedback.

---

## Documentation

<table>
<tr>
<td width="50%" valign="top">

<h3>🚀 Deployment</h3>

<a href="docs/deployment.md">
Deployment Guide
</a>

<br/>

<sub>Read before deploying to a server.</sub>

</td>
<td width="50%" valign="top">

<h3>🎨 Branding</h3>

<a href="src/lib/branding.ts">
Institution Branding
</a>

<br/>

<sub>Customize your institutional identity.</sub>

</td>
</tr>

<tr>
<td width="50%" valign="top">

<h3>🤝 Contributions</h3>

<a href="CONTRIBUTING.md">
Contribution Guidelines
</a>

</td>
<td width="50%" valign="top">

<h3>🔐 Security</h3>

<a href="SECURITY.md">
Security Policy
</a>

</td>
</tr>
</table>

---

## Contributing

We welcome contributions from developers,
educators and the open-source community.

<div align="center">

<a href="https://github.com/BuildLab-Nepal/student_feedback_engine_only/issues">
<img src="https://img.shields.io/badge/REPORT_AN_ISSUE-C8102E?style=for-the-badge&logo=github&logoColor=white"/>
</a>

<a href="CONTRIBUTING.md">
<img src="https://img.shields.io/badge/CONTRIBUTION_GUIDE-238636?style=for-the-badge&logo=git&logoColor=white"/>
</a>

<a href="SECURITY.md">
<img src="https://img.shields.io/badge/SECURITY_POLICY-161B22?style=for-the-badge&logo=github&logoColor=white"/>
</a>

</div>

Before contributing, please review
[CONTRIBUTING.md](CONTRIBUTING.md).

For security-related concerns, see
[SECURITY.md](SECURITY.md).

---

## License

Student Feedback Engine is released under the
[Apache License 2.0](LICENSE).

---

<div align="center">

## Part of the BuildLab Nepal Ecosystem

### Building the Digital Ecosystem.

Developing practical software that connects
people, processes and technology.

<br/>

<a href="https://github.com/BuildLab-Nepal">
<img src="https://img.shields.io/badge/EXPLORE_BUILDLAB_NEPAL-C8102E?style=for-the-badge&logo=github&logoColor=white"/>
</a>

<a href="mailto:buildlab.np@gmail.com">
<img src="https://img.shields.io/badge/CONTACT_US-161B22?style=for-the-badge&logo=gmail&logoColor=white"/>
</a>

<br/><br/>

**Built in Nepal. Designed for the World.**

<img src="https://capsule-render.vercel.app/api?type=waving&color=0:C8102E,100:161B22&height=110&section=footer" width="100%"/>

</div>
