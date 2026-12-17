import type { LegalContent } from '../types';

/**
 * Starting copy for the four legal pages. It is a draft for the operator to
 * complete in Admin → Content → Legal, not final legal advice: every value in
 * square brackets is a fact only they know (company name, ID, address, delivery
 * times), and `{store}` / `{email}` are filled from Settings at render time.
 *
 * The body format is deliberately tiny — `## ` starts a heading, `- ` a bullet,
 * a blank line a paragraph — so the textarea needs no toolbar and nothing can
 * inject markup. lib/rich-text.tsx renders it; seo-core.ts mirrors it for bots.
 */
export const DEFAULT_LEGAL: LegalContent = {
  pages: [
    {
      key: 'terms',
      title: 'Terms of Service',
      titleKa: 'მომსახურების პირობები',
      updatedAt: '2026-09-04',
      body: `## Who we are
This store is operated by [company legal name], identification number [ID number], registered at [address], Georgia (“{store}”, “we”). You can reach us at {email}.

## Placing an order
An order placed on the site is an offer to buy. The contract is formed when your payment is confirmed and the order confirmation page is shown. We may cancel an order if a product is unavailable or a listing carried an obvious pricing error; anything already paid is refunded in full.

## Prices and payment
Prices are shown in Georgian lari (GEL) and include VAT where it applies. Delivery charges are shown before you pay. Card payments are processed by Flitt; we never see or store your card details.

## Delivery
Delivery areas, times and charges are described on the Delivery page, which forms part of these terms.

## Returns
Your right to return products and how refunds are made are described on the Returns page, which also forms part of these terms.

## Product information
We describe products as accurately as we can. Colours can differ slightly between a screen and the product itself. Always read the manufacturer's label before use and stop using a product if irritation occurs.

## Your account
You are responsible for keeping your password confidential and for activity under your account. Tell us at once if you believe someone else has used it.

## Liability
Nothing in these terms limits liability that cannot be limited under the law of Georgia. Otherwise our liability in connection with an order is limited to the amount paid for it.

## Governing law
These terms are governed by the law of Georgia. Disputes are heard by the courts of Georgia unless mandatory consumer-protection rules provide otherwise.

## Changes
We may update these terms; the version shown on this page at the time of your order applies to it.`,
      bodyKa: `## ვინ ვართ
ამ მაღაზიას მართავს [კომპანიის იურიდიული სახელი], საიდენტიფიკაციო კოდი [კოდი], იურიდიული მისამართი: [მისამართი], საქართველო („{store}“, „ჩვენ“). დაგვიკავშირდით: {email}.

## შეკვეთის განთავსება
საიტზე განთავსებული შეკვეთა ყიდვის შეთავაზებაა. ხელშეკრულება იდება გადახდის დადასტურებისა და შეკვეთის დადასტურების გვერდის ჩვენების მომენტში. ჩვენ შეგვიძლია გავაუქმოთ შეკვეთა, თუ პროდუქტი მიუწვდომელია ან განცხადებაში ფასის აშკარა შეცდომა იყო; უკვე გადახდილი თანხა სრულად ბრუნდება.

## ფასები და გადახდა
ფასები მითითებულია ქართულ ლარში (GEL) და მოიცავს დღგ-ს, სადაც ის ვრცელდება. მიწოდების ღირებულება გადახდამდე ჩანს. ბარათით გადახდას ამუშავებს Flitt; ჩვენ არასდროს ვხედავთ და არ ვინახავთ თქვენი ბარათის მონაცემებს.

## მიწოდება
მიწოდების არეალი, ვადები და ღირებულება აღწერილია მიწოდების გვერდზე, რომელიც ამ პირობების ნაწილია.

## დაბრუნება
პროდუქტის დაბრუნების უფლება და თანხის დაბრუნების წესი აღწერილია დაბრუნების გვერდზე, რომელიც ასევე ამ პირობების ნაწილია.

## ინფორმაცია პროდუქტზე
პროდუქტებს რაც შეიძლება ზუსტად ვაღწერთ. ფერი ეკრანსა და რეალურ პროდუქტს შორის შეიძლება ოდნავ განსხვავდებოდეს. გამოყენებამდე ყოველთვის წაიკითხეთ მწარმოებლის ეტიკეტი და გაღიზიანების შემთხვევაში შეწყვიტეთ გამოყენება.

## თქვენი ანგარიში
თქვენ ხართ პასუხისმგებელი პაროლის კონფიდენციალურობასა და თქვენი ანგარიშით განხორციელებულ ქმედებებზე. თუ ფიქრობთ, რომ ანგარიში სხვამ გამოიყენა, დაუყოვნებლივ შეგვატყობინეთ.

## პასუხისმგებლობა
ეს პირობები არ ზღუდავს პასუხისმგებლობას, რომლის შეზღუდვაც საქართველოს კანონმდებლობით დაუშვებელია. სხვა შემთხვევაში, შეკვეთასთან დაკავშირებული ჩვენი პასუხისმგებლობა შემოიფარგლება მისთვის გადახდილი თანხით.

## მოქმედი კანონმდებლობა
ეს პირობები რეგულირდება საქართველოს კანონმდებლობით. დავებს განიხილავს საქართველოს სასამართლო, თუ მომხმარებელთა უფლებების დაცვის იმპერატიული ნორმებით სხვა რამ არ არის დადგენილი.

## ცვლილებები
ჩვენ შეგვიძლია განვაახლოთ ეს პირობები; თქვენს შეკვეთაზე ვრცელდება შეკვეთის მომენტში ამ გვერდზე მითითებული ვერსია.`
    },
    {
      key: 'privacy',
      title: 'Privacy Policy',
      titleKa: 'კონფიდენციალურობის პოლიტიკა',
      updatedAt: '2026-12-17',
      body: `## 1. General Provisions

This Privacy Policy describes how the LESIKO online store (hereinafter referred to as “LESIKO”, “we”, “us” or “our”) collects, uses, stores, transfers and protects the personal data of visitors and customers of https://www.lesiko.ge (hereinafter referred to as the “Website”), as well as individuals who contact us regarding orders and customer service.

The data controller is Individual Entrepreneur Nadzeya Fedarenka, identification number 305802940, registered in Georgia at: Georgia, Tbilisi, Besarion Zhgenti Street, N 49, Apartment N20.

For questions relating to personal data, please contact us at: lesikocos@gmail.com.

This Policy applies to sales and deliveries within Georgia, the European Union (EU), Israel, Turkey, Armenia and other countries available for ordering through the Website. It also applies to customer accounts, customer support communications, use of Website functionality and participation in LESIKO marketing activities.

We process personal data in accordance with the Law of Georgia on Personal Data Protection and other applicable legislation, including the EU General Data Protection Regulation (GDPR, Regulation (EU) 2016/679) where applicable, as well as applicable requirements of Israel, Turkey and Armenia.

## 2. Personal Data We Process

Depending on the Website functions you use, we may process the following categories of personal data:

- Contact information: first name, last name, telephone number and email address.
- Order and delivery information: recipient’s address, country, city, postal code, recipient details, delivery instructions, order contents and value, order number and status, purchase history, delivery history and returns.
- Customer account information: account identifier, settings, saved products, shopping cart, order history and loyalty programme information, where such functions are available.
- Payment information: payment method and status, amount, currency, payment identifier and information concerning refunds or disputed transactions received from payment service providers.
- Communication data: messages, customer support correspondence, complaints, reviews, documents and information necessary to verify an order, complaint or delivery.
- Technical information: IP address, browser and device type, language, visit time, security logs and cookie identifiers and, where appropriate consent has been provided, information regarding interactions with products, pages and advertisements.
- Additional information voluntarily provided for participation in the loyalty programme, promotional campaigns or consultations, such as cosmetic preferences or date of birth, where necessary for the relevant service.

Personal data may be obtained directly from you, collected automatically when you use the Website, or received from payment providers, logistics companies and other service providers involved in fulfilling your order.

If you place an order for another recipient, you should provide only the information necessary for delivery and ensure that you are entitled to provide such information to us. LESIKO will inform such recipient about the processing of their personal data where required by applicable law.

Only information required for us to accept payment, process, prepare, issue or deliver an order or comply with applicable legal requirements is mandatory for completing a purchase.

Failure to provide such information may make it impossible for us to fulfil your order.

Providing personal data for advertising purposes and optional Website functions is voluntary and is not a condition of purchase.

## 3. Purposes and Legal Bases for Processing

We process personal data for the following purposes:

a) Entering into and performing a sales contract

This includes:

- processing, confirming and preparing orders
- accepting payments
- delivery and collection of orders
- product exchanges and returns
- maintaining customer accounts
- responding to order-related enquiries

sending service-related notifications.

b) Compliance with legal obligations

This includes:

- accounting and tax record keeping
- preparation of legally required documentation
- compliance with customs and other regulatory requirements
- handling customer requests

responding to lawful requests from competent authorities.

c) Protection of the legitimate interests of LESIKO, customers and other persons

This may include:

- preventing fraud, unauthorized access and misuse
- ensuring the security and stable operation of the Website
- confirming purchases, payments and deliveries
- investigating disputed transactions

protecting legal rights in connection with complaints or legal proceedings.

Processing based on legitimate interests is carried out only to the extent necessary and proportionate, taking into account the rights and interests of the customer.

d) Based on separate voluntary consent

Where required by law, we rely on consent for:

- direct marketing
- personalized offers
- optional analytics and advertising technologies

other activities requiring consent under applicable legislation.

Acknowledging or accepting this Privacy Policy does not replace separate consent where such consent is legally required.

Withdrawal of consent does not affect the lawfulness of processing carried out before the withdrawal and does not stop processing that remains necessary for performance of a contract, compliance with law or another valid legal basis.

## 4. Payments, Transaction Security and Disputes

LESIKO uses the Flitt payment service for online payments, together with the relevant banks and payment institutions.

When using a secure payment form, bank card details are entered directly into the payment provider’s interface and processed by the provider in accordance with its own rules and policies.

LESIKO does not request a customer’s:

- PIN code
- online banking password
- one-time payment confirmation code

For the purposes of fulfilling orders, verifying payments, processing refunds and resolving disputes, including card transaction disputes and chargebacks, LESIKO may provide payment service providers and banks with information related to the transaction, including:

- order number
- purchased items
- transaction amount
- payment status
- confirmation of order placement
- proof of delivery
- relevant correspondence and supporting documents

Additional information will be requested or disclosed only where there is a lawful basis and only to the extent necessary for verification.

## 5. Disclosure of Personal Data to Third Parties

LESIKO provides personal data to third parties only where there is a lawful basis and only to the extent necessary.

Recipients may include:

- banks, payment systems and the Flitt online payment provider
- delivery services, couriers, postal operators, international transport companies and customs representatives
- hosting providers, technical support providers, e-commerce systems, accounting systems and customer service providers
- analytics, advertising and marketing communication providers, where the required consent has been obtained
- providers of virtual consultation services and other additional services, where the relevant functionality is used and an appropriate legal basis exists
- accountants, auditors, lawyers and other professional advisers where necessary to fulfil a contract, comply with applicable law or protect legal rights
- courts, tax authorities, customs authorities and other legally authorized public authorities

Service providers processing personal data on our behalf are required to comply with applicable confidentiality and security obligations.

Certain recipients, including banks and public authorities, may independently determine the purposes and legal bases for processing within the scope of their statutory authority.

LESIKO does not sell customers’ personal data as a separate commercial product.

In the event of a restructuring, merger, sale or transfer of the business, personal data may be transferred to a legal successor where there is a valid legal basis, appropriate safeguards are in place and customers are informed where required by law.

## 6. International Transfers of Personal Data

When goods are sold and delivered from Georgia to the EU, Israel, Turkey, Armenia and other available destinations, customer information may need to be provided to carriers, postal operators, customs representatives and competent authorities in the destination or transit country.

For international deliveries, we may provide information necessary for shipment and customs clearance, including:

- name
- contact information
- delivery address
- order contents
- order value
- information required for customs declarations

identification number, tax number or other information where required by applicable legislation.

Failure to provide information required for customs clearance may make delivery impossible.

Additional information is requested only where necessary and where an appropriate legal basis exists.

Foreign technical service providers may also process personal data outside Georgia where a lawful basis for such processing exists.

International transfers are carried out in compliance with Georgian legislation and other applicable data protection requirements, including through appropriate safeguards or another legally permitted transfer mechanism.

Where applicable law requires separate informed consent or authorization from a supervisory authority, such consent or authorization will be obtained before the transfer.

Merely acknowledging this Privacy Policy does not constitute authorization for the transfer of personal data to any country.

Customers may request information regarding applicable safeguards by contacting LESIKO at the email address provided in this Policy.

Where an international transfer falls within the scope of Chapter V of the GDPR, we use an appropriate transfer mechanism, which may include:

- an adequacy decision
- appropriate safeguards, such as the EU Standard Contractual Clauses, where applicable

another lawful derogation or transfer mechanism provided under the GDPR.

Information about or copies of applicable safeguards may be requested by email.

## 7. Marketing Communications and Personalized Offers

With your separate voluntary consent, LESIKO may send information about:

- new products
- new arrivals
- discounts
- promotions
- events
- special offers

Such communications may be sent by:

- email
- SMS
- telephone
- selected messaging applications

Using purchase history, interests or other additional personal data for direct marketing requires separate written consent, including appropriately recorded electronic consent.

You may withdraw your consent to marketing free of charge at any time by:

- using the unsubscribe link contained in a message
- using the opt-out mechanism provided through the relevant communication channel

sending a request to lesikocos@gmail.com.

We will stop using your personal data for advertising purposes within a reasonable period and no later than seven working days after receiving your request.

Opting out of marketing does not affect your ability to make purchases, use essential Website functions or receive service-related communications concerning orders, payments or deliveries.

## 8. Cookies and Similar Technologies

The Website may use strictly necessary technologies for:

- shopping cart functionality
- customer account login
- saving preferences
- fraud prevention

ensuring correct and secure Website operation.

Such technologies are used only where necessary for the relevant functions.

Optional analytics and advertising technologies, including tools used to measure advertising campaigns and personalize advertising, are used only after obtaining applicable consent.

You may accept or reject optional cookie categories and change your preferences through the Website’s cookie settings.

Disabling strictly necessary technologies through your browser may affect certain Website functions.

Refusing optional cookies should not prevent you from placing an order.

## 9. Customer Account, Consultations and Loyalty Programme

When you use a customer account, we process information necessary to:

- provide access to your account
- display your order history
- display saved products

provide other requested functions.

If you participate in the loyalty programme, personal data may be used to:

- record purchases
- determine applicable discount levels

provide bonuses and benefits available under the programme.

If the loyalty programme combines physical stores and the online store, information will be matched only where an appropriate legal basis exists and customers have been transparently informed about the relevant data controllers and processing activities.

When using the Whisperr virtual beauty consultant, the text of your enquiry may be processed by the relevant service provider.

The consultation is intended to assist with cosmetic product selection and does not constitute or replace medical diagnosis.

Please do not submit:

- medical documents
- information about medical diagnoses
- photographs that allow you to be personally identified

other sensitive personal data,

unless you have first received specific information regarding such processing and, where required, provided appropriate consent.

If functions involving health information or image analysis are introduced, we will provide specific information regarding:

- processing purposes
- recipients
- retention periods
- possible international transfers

applicable legal bases,

before collecting such information.

## 10. Data Retention

We retain personal data only for as long as necessary for the purposes for which it was collected, subject to applicable legal requirements and exceptions.

Order and payment information is retained during order fulfilment and for applicable accounting, tax, customs, legal claim and dispute limitation periods.

Customer account information is retained while the account remains active. Following deletion of the account, personal data is deleted or anonymized unless retention is required by law or necessary for the protection of legal rights.

Customer communications and proof of delivery are retained until the relevant request or complaint is resolved and for the applicable limitation period relating to possible claims.

Marketing information is retained until consent is withdrawn or the relevant marketing purpose ceases. Information concerning the fact and date of consent and withdrawal may be retained during the period of marketing processing and for one year thereafter where required by law.

Technical logs, cookies and analytics information are retained for periods appropriate to their specific purpose and as specified in the settings of the relevant technologies.

At the end of the applicable retention period, personal data is deleted, destroyed or irreversibly anonymized unless continued retention is required by law.

## 11. Personal Data Security

LESIKO takes organizational and technical measures proportionate to the relevant risks in order to prevent:

- unauthorized access
- loss
- alteration

unlawful disclosure of personal data.

Access to personal data is provided to employees and service providers only to the extent necessary to perform their duties.

Where a personal data security breach occurs, we take appropriate measures and notify the competent supervisory authority and affected individuals where required and within the time limits prescribed by applicable law.

Customers should:

- use strong passwords
- avoid sharing account login details with third parties

notify us promptly of suspicious activity.

These recommendations do not limit LESIKO’s responsibilities under applicable legislation.

## 12. Customer Rights

Subject to applicable legislation, you may have the right to:

- receive information regarding the processing of your personal data and obtain access to it, including a copy
- request correction, clarification, supplementation or updating of inaccurate data
- request restriction, termination, deletion, destruction or blocking of personal data where there are lawful grounds to do so
- withdraw consent at any time
- receive your personal data and transmit it to another controller where data portability rights apply
- object to processing where such a right is provided by law and receive information concerning automated processing and profiling
- request review of a decision based solely on automated processing that significantly affects your rights, where provided by law

submit a complaint to the competent supervisory authority or court.

Requests may be submitted by email to:

lesikocos@gmail.com

To prevent disclosure of personal data to unauthorized persons, we may request reasonable proof of identity where we have justified doubts regarding the identity of the person making the request.

Requests will be handled within the time limits established by applicable law.

We may retain or continue processing certain personal data where an independent lawful basis exists, including where processing is necessary to:

- comply with a legal obligation
- protect legal rights
- handle disputes

prevent fraud.

In Georgia, supervisory functions relating to personal data protection are performed by the State Audit Office of Georgia.

Submitting a complaint to the supervisory authority or a court does not require you to first contact LESIKO.

## 13. Additional Information for Customers in the EU and Other Countries

Where processing falls within the scope of the GDPR, Website visitors and customers may additionally have:

- the right to object to processing based on legitimate interests
- the right to restriction of processing
- the right to data portability where applicable

an unconditional right to object to direct marketing.

Requests are handled without undue delay and generally within one month, subject to any extension permitted under the GDPR.

Customers may submit a complaint to the competent data protection authority in the EU, particularly in the country of:

- habitual residence
- place of work

the alleged infringement.

The processing of personal data of customers from Israel, Turkey and Armenia is also carried out taking into account local legal requirements applicable to LESIKO.

Where the relevant legislation provides additional rights relating to access, correction, deletion, restriction of processing or complaints to a supervisory authority, customers may exercise such rights in accordance with the applicable procedure.

Questions regarding personal data processing may be submitted to:

lesikocos@gmail.com

## 14. Minors

The Website is primarily intended for customers who are legally capable of entering into transactions independently under applicable law.

Where processing of personal data relating to a person under the age of 16 is based on consent, consent from a parent or other legal representative is required unless applicable legislation provides otherwise.

Additional legal requirements may apply to special categories of personal data concerning minors.

Where we become aware that a child’s personal data has been collected unlawfully, we will take appropriate measures to stop processing and delete the relevant data unless continued retention is required by law.

## 15. Changes to this Privacy Policy

LESIKO may update this Privacy Policy in response to changes in:

- applicable legislation
- technical solutions

store operations and business processes.

The current version of the Policy and its effective date will be published on the Website.

Where an amendment materially affects customer rights, we will provide the required notice and, where necessary, obtain new consent.

Changes to this Privacy Policy do not automatically authorize LESIKO to process previously collected personal data for new purposes.

## 16. Contact Information

LESIKO

Website: https://www.lesiko.ge

Data Controller: Individual Entrepreneur Nadzeya Fedarenka

Identification Number: 305802940

Registered Address: Georgia, Tbilisi, Besarion Zhgenti Street, N 49, Apartment N20

Email for personal data and privacy enquiries: lesikocos@gmail.com`,
      bodyKa: `## 1. ზოგადი დებულებები

წინამდებარე პოლიტიკა აღწერს, თუ როგორ აგროვებს, იყენებს, ინახავს, გადასცემს და იცავს ინტერნეტ-მაღაზია LESIKO (შემდგომში — LESIKO, „ჩვენ“) ვებგვერდის https://www.lesiko.ge (შემდგომში — „ვებგვერდი“) ვიზიტორებისა და მომხმარებლების პერსონალურ მონაცემებს, აგრეთვე იმ პირების მონაცემებს, რომლებიც მოგვმართავენ შეკვეთებსა და მომსახურებასთან დაკავშირებულ საკითხებზე.

პერსონალური მონაცემების დამუშავებაზე პასუხისმგებელი პირია ინდივიდუალური მეწარმე Nadzeya Fedarenka (Надежда Федоренко), საიდენტიფიკაციო ნომერი 305802940, რეგისტრირებული საქართველოში მისამართზე: Georgia, Tbilisi, Besarion Zhgenti Street, N 49, Apartment N20.

პერსონალურ მონაცემებთან დაკავშირებულ საკითხებზე საკონტაქტო ელფოსტა: lesikocos@gmail.com.

პოლიტიკა ვრცელდება გაყიდვებსა და მიწოდებაზე საქართველოში, ევროკავშირის (EU) ქვეყნებში, ისრაელში, თურქეთში, სომხეთსა და სხვა ქვეყნებში, რომლებშიც ვებგვერდის მეშვეობით შეკვეთა ხელმისაწვდომია.

იგი ასევე ვრცელდება პირადი ანგარიშის გამოყენებაზე, მომხმარებელთა მხარდაჭერის სამსახურთან კომუნიკაციაზე, ვებგვერდის ფუნქციების გამოყენებასა და LESIKO-ს მარკეტინგულ აქტივობებში მონაწილეობაზე.

ჩვენ ვამუშავებთ მონაცემებს საქართველოს „პერსონალურ მონაცემთა დაცვის შესახებ“ კანონისა და სხვა მოქმედი სამართლებრივი ნორმების შესაბამისად, მათ შორის ევროკავშირის მონაცემთა დაცვის ზოგადი რეგულაციის — GDPR (რეგულაცია (EU) 2016/679) — იმ დამუშავების მიმართ, რომელზეც იგი ვრცელდება, აგრეთვე ისრაელის, თურქეთისა და სომხეთის შესაბამისი მოქმედი მოთხოვნების გათვალისწინებით.

ნორმატიული წყაროები: საქართველოს კანონმდებლობა; GDPR.

## 2. რა მონაცემებს ვამუშავებთ

ვებგვერდის თქვენს მიერ გამოყენებული ფუნქციების მიხედვით, ჩვენ შეიძლება დავამუშაოთ შემდეგი კატეგორიის მონაცემები:

- საკონტაქტო მონაცემები: სახელი, გვარი, ტელეფონის ნომერი, ელექტრონული ფოსტის მისამართი.
- შეკვეთის გაფორმებისა და მიწოდების მონაცემები: მიმღების მისამართი, ქვეყანა, ქალაქი, საფოსტო ინდექსი, მიმღების შესახებ ინფორმაცია, მიწოდების კომენტარები, შეკვეთის შემადგენლობა და ღირებულება, შეკვეთის ნომერი და სტატუსი, შესყიდვების, მიწოდებისა და დაბრუნებების ისტორია.
- პირადი ანგარიშის მონაცემები: ანგარიშის იდენტიფიკატორი, პარამეტრები, რჩეული პროდუქტები, კალათა, შეკვეთების ისტორია და ლოიალობის პროგრამასთან დაკავშირებული ინფორმაცია, თუ შესაბამისი ფუნქციები ხელმისაწვდომია.
- გადახდის მონაცემები: გადახდის მეთოდი და სტატუსი, თანხა, ვალუტა, გადახდის იდენტიფიკატორი და გადახდის ორგანიზაციისგან მიღებული ინფორმაცია თანხის დაბრუნების ან სადავო ოპერაციების შესახებ.
- მომართვების მონაცემები: შეტყობინებები, მხარდაჭერის სამსახურთან მიმოწერა, საჩივრები, შეფასებები, დოკუმენტები და ინფორმაცია, რომლებიც საჭიროა შეკვეთის, პრეტენზიის ან მიწოდების შესამოწმებლად.
- ტექნიკური მონაცემები: IP-მისამართი, ბრაუზერისა და მოწყობილობის ტიპი, ენა, ვიზიტის დრო, უსაფრთხოების ჟურნალები და cookie-ფაილების იდენტიფიკატორები, ხოლო შესაბამისი თანხმობის არსებობის შემთხვევაში — ინფორმაცია პროდუქტებთან, გვერდებთან და რეკლამასთან თქვენი ურთიერთქმედების შესახებ.
- დამატებითი ინფორმაცია, რომელიც ნებაყოფლობით არის მოწოდებული ლოიალობის პროგრამაში, აქციებში ან კონსულტაციებში მონაწილეობის მიზნით, მაგალითად, კოსმეტიკის მიმართ თქვენი პრეფერენციები ან დაბადების თარიღი, თუ ეს საჭიროა კონკრეტული მომსახურებისთვის.

მონაცემებს ვიღებთ უშუალოდ თქვენგან, ავტომატურად — ვებგვერდის გამოყენებისას, აგრეთვე გადახდის, ლოგისტიკური და სხვა მომსახურების მომწოდებლებისგან, რომლებიც მონაწილეობენ შეკვეთის შესრულებაში.

თუ შეკვეთას სხვა მიმღებისთვის აფორმებთ, მოგვაწოდეთ მხოლოდ მიწოდებისთვის აუცილებელი ინფორმაცია და დარწმუნდით, რომ გაქვთ უფლება ეს მონაცემები გადმოგვცეთ. LESIKO ასეთ მიმღებს მისი მონაცემების დამუშავების შესახებ კანონმდებლობის შესაბამისად აცნობებს.

შესყიდვის განსახორციელებლად სავალდებულოა მხოლოდ ის მონაცემები, რომელთა გარეშე ჩვენ ვერ შევძლებთ გადახდის მიღებას, შეკვეთის გაფორმებას, გაცემას ან მიწოდებას ან კანონით დაკისრებული მოთხოვნების შესრულებას.

ამ მონაცემების მოწოდებაზე უარმა შეიძლება შეკვეთის შესრულება შეუძლებელი გახადოს.

რეკლამისა და არასავალდებულო ფუნქციებისთვის მონაცემების მიწოდება ნებაყოფლობითია და არ წარმოადგენს შესყიდვის პირობას.

## 3. დამუშავების მიზნები და სამართლებრივი საფუძვლები

ჩვენ ვამუშავებთ მონაცემებს:

ა) ნასყიდობის ხელშეკრულების დადებისა და შესრულებისთვის: შეკვეთის გაფორმების, დადასტურებისა და დაკომპლექტების, გადახდის მიღების, მიწოდების, საქონლის გაცემის, გაცვლის ან დაბრუნების, პირადი ანგარიშის მართვის, შეკვეთასთან დაკავშირებულ კითხვებზე პასუხის გაცემისა და მომსახურებასთან დაკავშირებული შეტყობინებების გაგზავნის მიზნით.

ბ) სამართლებრივი ვალდებულებების შესასრულებლად: საბუღალტრო და საგადასახადო აღრიცხვის წარმოების, სავალდებულო დოკუმენტების გაფორმების, საბაჟო და სხვა მოთხოვნების შესრულების, განცხადებების განხილვისა და უფლებამოსილი ორგანოების კანონიერი მოთხოვნების შესრულების მიზნით.

გ) LESIKO-ს, მომხმარებლებისა და სხვა პირების კანონიერი ინტერესების დასაცავად: თაღლითობის, არაუფლებამოსილი წვდომისა და ბოროტად გამოყენების პრევენციისთვის, ვებგვერდის უსაფრთხო და სტაბილური ფუნქციონირების უზრუნველსაყოფად, შესყიდვის, გადახდისა და მიწოდების ფაქტის დასადასტურებლად, სადავო ოპერაციების შესამოწმებლად, პრეტენზიებისა და სასამართლო დავების შემთხვევაში უფლებების დასაცავად.

ამ საფუძველზე დამუშავება ხორციელდება მხოლოდ აუცილებელი და პროპორციული მოცულობით, მომხმარებლის უფლებებისა და ინტერესების გათვალისწინებით.

დ) ცალკე, ნებაყოფლობითი თანხმობის საფუძველზე: პირდაპირი რეკლამის, პერსონალიზებული შეთავაზებების, არასავალდებულო ანალიტიკური ან სარეკლამო ტექნოლოგიებისა და სხვა მიზნებისთვის, როდესაც კანონმდებლობა თანხმობას მოითხოვს.

წინამდებარე პოლიტიკის გაცნობის დადასტურება არ ცვლის ცალკე თანხმობას იმ შემთხვევებში, როდესაც ასეთი თანხმობა აუცილებელია.

თანხმობის გაუქმება გავლენას არ ახდენს მანამდე განხორციელებული დამუშავების კანონიერებაზე და არ წყვეტს იმ დამუშავებას, რომელიც აუცილებელია ხელშეკრულების, კანონის ან სხვა მოქმედი სამართლებრივი საფუძვლის შესაბამისად.

## 4. გადახდა, ოპერაციების უსაფრთხოება და დავები

ონლაინ-გადახდების მისაღებად LESIKO იყენებს Flitt-ის გადახდის სერვისს შესაბამისი ბანკებისა და გადახდის ორგანიზაციების მონაწილეობით.

დაცული გადახდის ფორმის გამოყენებისას საბანკო ბარათის მონაცემები შეყვანილია გადახდის პროვაიდერის ინტერფეისში და მუშავდება მის მიერ მისი წესების შესაბამისად.

LESIKO მომხმარებლისგან არ ითხოვს ბარათის PIN-კოდს, ინტერნეტ-ბანკის პაროლს ან გადახდის ერთჯერად დამადასტურებელ კოდს.

შეკვეთის შესრულების, გადახდის შემოწმების, თანხის დაბრუნებისა და დავების განხილვის მიზნით, მათ შორის საბარათე ოპერაციის გასაჩივრების — chargeback-ის — შემთხვევაში, LESIKO უფლებამოსილია გადახდის ორგანიზაციებსა და ბანკებს მიაწოდოს ოპერაციასთან დაკავშირებული ინფორმაცია:

შეკვეთის ნომერი, შესყიდვის შემადგენლობა, თანხა, გადახდის სტატუსი, შეკვეთის გაფორმებისა და მიწოდების დამადასტურებელი ინფორმაცია, აგრეთვე შესაბამისი მიმოწერა და დოკუმენტები.

დამატებითი ინფორმაცია მოთხოვნილი იქნება მხოლოდ შესაბამისი სამართლებრივი საფუძვლის არსებობისას და შემოწმებისთვის აუცილებელი მოცულობით.

## 5. მონაცემების სხვა პირებისთვის გადაცემა

LESIKO პერსონალურ მონაცემებს მესამე პირებს გადასცემს მხოლოდ შესაბამისი სამართლებრივი საფუძვლის არსებობისას და აუცილებელი მოცულობით.

მონაცემთა მიმღებები შეიძლება იყვნენ:

- ბანკები, გადახდის სისტემები და ონლაინ-გადახდის პროვაიდერი Flitt;
- მიწოდების სერვისები, კურიერები, საფოსტო და საერთაშორისო სატრანსპორტო კომპანიები, საბაჟო წარმომადგენლები;
- ჰოსტინგის, ტექნიკური მხარდაჭერის, მაღაზიის მართვის სისტემების, აღრიცხვისა და მომხმარებელთა მომსახურების მომწოდებლები;
- ანალიტიკის, რეკლამისა და მარკეტინგული კომუნიკაციების მომსახურების მომწოდებლები — საჭირო თანხმობის არსებობის შემთხვევაში;
- ვირტუალური კონსულტანტისა და სხვა დამატებითი სერვისების მომწოდებლები — შესაბამისი ფუნქციის გამოყენებისა და სათანადო სამართლებრივი საფუძვლის არსებობის შემთხვევაში;
- ბუღალტრები, აუდიტორები, იურისტები და სხვა პროფესიონალი კონსულტანტები, როდესაც ეს აუცილებელია ხელშეკრულების შესრულებისთვის, კანონმდებლობის დაცვისთვის ან უფლებების დასაცავად;
- სასამართლოები, საგადასახადო, საბაჟო და სხვა კანონით უფლებამოსილი ორგანოები.

პროვაიდერები, რომლებიც მონაცემებს ჩვენი დავალებით ამუშავებენ, ვალდებულნი არიან დაიცვან მოქმედი კონფიდენციალურობისა და უსაფრთხოების მოთხოვნები.

ზოგიერთ მიმღებს, მაგალითად ბანკებს ან სახელმწიფო ორგანოებს, საკუთარი უფლებამოსილების ფარგლებში მონაცემთა დამუშავების საფუძვლების დამოუკიდებლად განსაზღვრა შეუძლიათ.

LESIKO არ ყიდის მომხმარებელთა პერსონალურ მონაცემებს როგორც დამოუკიდებელ პროდუქტს.

კომპანიის სტრუქტურის ცვლილების ან ბიზნესის გადაცემის შემთხვევაში მონაცემები შესაძლოა გადაეცეს სამართალმემკვიდრეს შესაბამისი სამართლებრივი საფუძვლის, დაცვის აუცილებელი ზომებისა და კანონით გათვალისწინებულ შემთხვევებში მომხმარებელთა ინფორმირების პირობებში.

## 6. მონაცემთა საერთაშორისო გადაცემა

საქართველოდან ევროკავშირის ქვეყნებში, ისრაელში, თურქეთში, სომხეთსა და სხვა ხელმისაწვდომ მიმართულებებში გაყიდვისა და მიწოდებისას თქვენი მონაცემები შესაძლოა საჭირო იყოს გადამზიდავებისთვის, საფოსტო ოპერატორებისთვის, საბაჟო წარმომადგენლებისა და დანიშნულების ან ტრანზიტის ქვეყნის უფლებამოსილი ორგანოებისთვის.

საერთაშორისო მიწოდებისთვის ჩვენ გადავცემთ გზავნილისა და მიმღების შესახებ აუცილებელ ინფორმაციას:

სახელს, საკონტაქტო მონაცემებს, მისამართს, შეკვეთის შემადგენლობასა და ღირებულებას, საბაჟო დეკლარაციისთვის საჭირო მონაცემებს, ხოლო ცალკეულ შემთხვევებში — საიდენტიფიკაციო ან საგადასახადო ნომერს ან სხვა მონაცემებს, თუ ამას მოქმედი მოთხოვნები ითვალისწინებს.

საბაჟო გაფორმებისთვის სავალდებულო მონაცემების მოწოდებაზე უარმა შესაძლოა მიწოდება შეუძლებელი გახადოს.

დამატებითი მონაცემები მოთხოვნილი იქნება მხოლოდ საჭიროების და სათანადო სამართლებრივი საფუძვლის არსებობის შემთხვევაში.

უცხოურმა ტექნიკურმა მომწოდებლებმაც შესაძლოა დაამუშაონ მონაცემები საქართველოს ფარგლებს გარეთ შესაბამისი სამართლებრივი საფუძვლის არსებობისას.

მონაცემთა გადაცემა ხორციელდება საქართველოს კანონმდებლობისა და სხვა მოქმედი სამართლებრივი ნორმების მოთხოვნების დაცვით, მათ შორის დაცვის საკმარისი გარანტიების ან კანონით გათვალისწინებული სხვა საფუძვლის არსებობისას.

თუ კანონმდებლობა მოითხოვს ცალკე ინფორმირებულ თანხმობას ან ზედამხედველი ორგანოს ნებართვას, ასეთ თანხმობას ან ნებართვას გადაცემამდე მივიღებთ.

წინამდებარე პოლიტიკის გაცნობა თავისთავად არ წარმოადგენს მონაცემების ნებისმიერ ქვეყანაში გადაცემის ნებართვას.

მომხმარებელს უფლება აქვს LESIKO-ს საკონტაქტო მისამართის მეშვეობით მოითხოვოს ინფორმაცია გამოყენებული დაცვის გარანტიების შესახებ.

თუ საერთაშორისო გადაცემა ექცევა GDPR-ის V თავის მოქმედების სფეროში, ჩვენ ვიყენებთ მასში გათვალისწინებულ გადაცემის მექანიზმს: ადეკვატურობის შესახებ გადაწყვეტილებას, სათანადო გარანტიებს — მაგალითად, ევროკავშირის სტანდარტულ სახელშეკრულებო დებულებებს, თუ ისინი გამოიყენება — ან შესაბამის კანონიერ გამონაკლისს.

აუცილებელი დაცვის გარანტიების ასლის ან მათ შესახებ ინფორმაციის მოთხოვნა შესაძლებელია ელექტრონული ფოსტით.

## 7. სარეკლამო შეტყობინებები და პერსონალური შეთავაზებები

ცალკე ნებაყოფლობითი თანხმობის საფუძველზე LESIKO-მ შესაძლოა გამოგიგზავნოთ ინფორმაცია სიახლეების, ახალი შემოტანების, ფასდაკლებების, აქციების, ღონისძიებებისა და შეთავაზებების შესახებ ელექტრონული ფოსტით, SMS-ით, ტელეფონით ან თქვენ მიერ არჩეული მესენჯერის მეშვეობით.

შესყიდვების ისტორიის, ინტერესებისა და სხვა დამატებითი მონაცემების პირდაპირი მარკეტინგისთვის გამოყენება მოითხოვს ცალკე წერილობით თანხმობას, მათ შორის სათანადოდ დაფიქსირებულ ელექტრონულ თანხმობას.

თქვენ შეგიძლიათ ნებისმიერ დროს და უფასოდ უარი თქვათ რეკლამის მიღებაზე შეტყობინებაში განთავსებული გამოწერის გაუქმების ბმულით, შესაბამის არხში გათვალისწინებული გზით ან მოთხოვნის გაგზავნით მისამართზე lesikocos@gmail.com.

ჩვენ შევწყვეტთ სარეკლამო დამუშავებას გონივრულ ვადაში, თუმცა მოთხოვნის მიღებიდან არაუგვიანეს შვიდი სამუშაო დღისა.

რეკლამაზე უარი არ ზღუდავს თქვენს შესაძლებლობას განახორციელოთ შესყიდვები, გამოიყენოთ ვებგვერდის აუცილებელი ფუნქციები ან მიიღოთ შეკვეთასთან, გადახდასა და მიწოდებასთან დაკავშირებული მომსახურების შეტყობინებები.

## 8. Cookie-ფაილები და მსგავსი ტექნოლოგიები

ვებგვერდმა შესაძლოა გამოიყენოს აუცილებელი ტექნოლოგიები კალათის ფუნქციონირებისთვის, პირად ანგარიშში შესვლისთვის, პარამეტრების შესანახად, თაღლითობისგან დასაცავად და ვებგვერდის გამართული მუშაობისთვის.

მათი გამოყენება შეზღუდულია შესაბამისი ფუნქციისთვის აუცილებელი მიზნებით.

არასავალდებულო ანალიტიკური და სარეკლამო ტექნოლოგიები, მათ შორის სარეკლამო კამპანიების ეფექტიანობის გაზომვისა და რეკლამის პერსონალიზაციის ინსტრუმენტები, გამოიყენება მხოლოდ შესაბამისი თანხმობის მიღების შემდეგ.

თქვენ შეგიძლიათ მიიღოთ ან უარყოთ არასავალდებულო კატეგორიები და შეცვალოთ არჩევანი ვებგვერდის cookie-ების პარამეტრებში.

ბრაუზერში აუცილებელი ტექნოლოგიების გამორთვამ შესაძლოა ცალკეული ფუნქციების მუშაობა შეაფერხოს, ხოლო არასავალდებულო ტექნოლოგიებზე უარი არ უნდა უშლიდეს ხელს შეკვეთის გაფორმებას.

## 9. პირადი ანგარიში, კონსულტაციები და ლოიალობის პროგრამა

პირადი ანგარიშის გამოყენებისას ჩვენ ვამუშავებთ იმ მონაცემებს, რომლებიც აუცილებელია სისტემაში შესვლის, შეკვეთების ისტორიისა და რჩეული პროდუქტების ჩვენებისა და მოთხოვნილი ფუნქციების უზრუნველსაყოფად.

თუ მონაწილეობთ ლოიალობის პროგრამაში, მონაცემები შეიძლება გამოყენებული იყოს შესყიდვების აღრიცხვის, ფასდაკლების დონის განსაზღვრისა და პროგრამის წესებით გათვალისწინებული ბონუსების გაცემისთვის.

თუ პროგრამა აერთიანებს ფიზიკურ მაღაზიებსა და ინტერნეტ-მაღაზიას, მონაცემების ერთმანეთთან დაკავშირება ხდება მხოლოდ სათანადო სამართლებრივი საფუძვლისა და შესაბამისი ოპერატორების შესახებ გამჭვირვალე ინფორმირების პირობებში.

ვირტუალური beauty-კონსულტანტის Whisperr-ის გამოყენებისას თქვენი მიმართვის ტექსტი შესაძლოა დამუშავდეს სერვისის მომწოდებლის მიერ.

კონსულტაცია განკუთვნილია კოსმეტიკის შერჩევისთვის და არ ცვლის სამედიცინო დიაგნოსტიკას.

არ გამოგზავნოთ სამედიცინო დოკუმენტები, დიაგნოზების შესახებ ინფორმაცია, თქვენი იდენტიფიცირების შესაძლებლობის მქონე ფოტოები ან სხვა განსაკუთრებული კატეგორიის მონაცემები ასეთი დამუშავების შესახებ ცალკე ინფორმაციისა და აუცილებელი თანხმობის გარეშე.

ჯანმრთელობასთან დაკავშირებული მონაცემების ან ფოტოების ანალიზის ფუნქციის ჩართვის შემთხვევაში, მათი შეგროვებამდე მოგაწვდით სპეციალურ ინფორმაციას დამუშავების მიზნების, მიმღებების, შენახვის ვადების, შესაძლო საერთაშორისო გადაცემისა და სამართლებრივი საფუძვლების შესახებ.

## 10. მონაცემთა შენახვის ვადები

ჩვენ პერსონალურ მონაცემებს ვინახავთ მხოლოდ იმ პერიოდით, რომელიც აუცილებელია მათი შეგროვების მიზნების მისაღწევად, კანონით გათვალისწინებული გამონაკლისების გათვალისწინებით.

- შეკვეთებისა და გადახდების შესახებ ინფორმაცია — შეკვეთის შესრულების პერიოდში და საბუღალტრო, საგადასახადო და საბაჟო აღრიცხვის, აგრეთვე მოთხოვნების წარდგენისა და განხილვისთვის მოქმედი ვადების განმავლობაში.
- პირადი ანგარიშის მონაცემები — ანგარიშის გამოყენების პერიოდში; მისი წაშლის შემდეგ მონაცემები იშლება ან ხდება მათი ანონიმიზაცია, გარდა იმ მონაცემებისა, რომელთა შენახვაც აუცილებელია კანონის შესაბამისად ან უფლებების დასაცავად.
- მომართვები და მიწოდების დადასტურებები — მომართვის განხილვის დასრულებამდე და მასთან დაკავშირებული მოთხოვნების წარდგენის მოქმედი ვადის განმავლობაში.
- მარკეტინგული მონაცემები — თანხმობის გაუქმებამდე ან სარეკლამო მიზნის შეწყვეტამდე. თანხმობისა და მისი გაუქმების ფაქტი და თარიღი ინახება სარეკლამო დამუშავების პერიოდში და მისი შეწყვეტიდან ერთი წლის განმავლობაში, კანონმდებლობის შესაბამისად.
- ტექნიკური ჟურნალები, cookie-ფაილები და ანალიტიკური მონაცემები — მათი კონკრეტული მიზნისთვის აუცილებელი და შესაბამისი ტექნოლოგიების პარამეტრებში მითითებული ვადებით.

შესაბამისი ვადის გასვლის შემდეგ მონაცემები იშლება, ნადგურდება ან ხდება მათი შეუქცევადი ანონიმიზაცია, თუ მათი შემდგომი შენახვა კანონით არ არის გათვალისწინებული.

## 11. პერსონალური მონაცემების დაცვა

LESIKO იღებს რისკების შესაბამის ორგანიზაციულ და ტექნიკურ ზომებს პერსონალურ მონაცემებზე უკანონო წვდომის, დაკარგვის, შეცვლისა და გამჟღავნების თავიდან ასაცილებლად.

მონაცემებზე წვდომა თანამშრომლებსა და მომსახურების მომწოდებლებს ენიჭებათ მხოლოდ მათი მოვალეობების ფარგლებში.

უსაფრთხოების დარღვევის გამოვლენის შემთხვევაში ჩვენ ვიღებთ საჭირო ზომებს და კანონით გათვალისწინებულ შემთხვევებსა და ვადებში ვაცნობებთ ზედამხედველ ორგანოსა და დაზარალებულ პირებს.

მომხმარებელმა უნდა გამოიყენოს საიმედო პაროლი, არ გადასცეს ანგარიშზე წვდომის მონაცემები სხვა პირებს და დაუყოვნებლივ შეგვატყობინოს საეჭვო აქტივობის შესახებ.

ეს რეკომენდაციები არ ზღუდავს LESIKO-ს კანონმდებლობით გათვალისწინებულ პასუხისმგებლობას.

## 12. მომხმარებლის უფლებები

მოქმედი კანონმდებლობის შესაბამისად, თქვენ გაქვთ უფლება:

- მიიღოთ ინფორმაცია თქვენი პერსონალური მონაცემების დამუშავების შესახებ და მათზე წვდომა, მათ შორის ასლის მიღება;
- მოითხოვოთ არაზუსტი მონაცემების გასწორება, დაზუსტება, შევსება და განახლება;
- მოითხოვოთ მონაცემთა დამუშავების შეწყვეტა, წაშლა, განადგურება ან დაბლოკვა, როდესაც არსებობს კანონით გათვალისწინებული საფუძვლები;
- ნებისმიერ დროს გააუქმოთ თანხმობა;
- კანონით გათვალისწინებულ შემთხვევებში მიიღოთ მონაცემები და გადასცეთ ისინი სხვა ოპერატორს;
- გააპროტესტოთ მონაცემთა დამუშავება, როდესაც ასეთი უფლება კანონით არის გათვალისწინებული, და მიიღოთ ინფორმაცია ავტომატიზებული დამუშავებისა და პროფილირების შესახებ;
- კანონით გათვალისწინებულ შემთხვევებში მოითხოვოთ იმ გადაწყვეტილების გადახედვა, რომელიც მიღებულია მხოლოდ ავტომატიზებული გზით და არსებით გავლენას ახდენს თქვენს უფლებებზე;
- მიმართოთ საჩივრით უფლებამოსილ ზედამხედველ ორგანოს ან სასამართლოს.

მოთხოვნის გაგზავნა შესაძლებელია ელექტრონული ფოსტის მისამართზე: lesikocos@gmail.com.

მონაცემების სხვა პირისთვის უკანონოდ გამჟღავნების თავიდან ასაცილებლად, თუ განმცხადებლის ვინაობასთან დაკავშირებით გვაქვს დასაბუთებული ეჭვი, უფლებამოსილი ვართ მოვითხოვოთ მისი ვინაობის პროპორციული დადასტურება.

მოთხოვნები განიხილება კანონით განსაზღვრულ ვადებში.

ჩვენ შეიძლება შევინარჩუნოთ ან გავაგრძელოთ ცალკეული მონაცემების დამუშავება დამოუკიდებელი სამართლებრივი საფუძვლის არსებობისას, მათ შორის სავალდებულო სამართლებრივი მოთხოვნის შესრულების, უფლებების დაცვის, დავის განხილვის ან თაღლითობის პრევენციის მიზნით.

საქართველოში პერსონალურ მონაცემთა დაცვის სფეროში ზედამხედველობის ფუნქციებს ახორციელებს საქართველოს სახელმწიფო აუდიტის სამსახური (State Audit Office of Georgia).

მისთვის ან სასამართლოსთვის მიმართვა არ მოითხოვს LESIKO-სთვის წინასწარ მიმართვას.

## 13. დამატებითი ინფორმაცია ევროკავშირისა და სხვა ქვეყნების მომხმარებლებისთვის

თუ მონაცემთა დამუშავება ექცევა GDPR-ის მოქმედების სფეროში, მომხმარებელს ან ვებგვერდის ვიზიტორს დამატებით შეუძლია ისარგებლოს:

კანონიერი ინტერესის საფუძველზე დამუშავების წინააღმდეგ შეწინააღმდეგების უფლებით, დამუშავების შეზღუდვის უფლებით, კანონით გათვალისწინებულ შემთხვევებში მონაცემთა პორტაბელურობის უფლებით და პირდაპირი მარკეტინგის წინააღმდეგ შეწინააღმდეგების უპირობო უფლებით.

მოთხოვნები განიხილება დაუსაბუთებელი დაყოვნების გარეშე, როგორც წესი, ერთი თვის განმავლობაში, GDPR-ით გათვალისწინებულ შემთხვევებსა და წესით ამ ვადის გაგრძელების შესაძლებლობით.

მომხმარებელს უფლება აქვს მიმართოს ევროკავშირის მონაცემთა დაცვის შესაბამის უფლებამოსილ ორგანოს, მათ შორის მისი ჩვეულებრივი საცხოვრებელი ადგილის, სამუშაო ადგილის ან სავარაუდო დარღვევის ადგილის მიხედვით.

ისრაელის, თურქეთისა და სომხეთის მომხმარებელთა მონაცემების დამუშავება ასევე ხორციელდება LESIKO-ს მიმართ მოქმედი ადგილობრივი მოთხოვნების გათვალისწინებით.

თუ შესაბამისი კანონმდებლობა მომხმარებელს ანიჭებს დამატებით უფლებას მონაცემებზე წვდომის, მათი გასწორების, წაშლის, დამუშავების შეზღუდვის ან ზედამხედველ ორგანოსთვის მიმართვის შესახებ, მას შეუძლია ისარგებლოს ამ უფლებებით კანონით დადგენილი წესით.

მონაცემთა დამუშავებასთან დაკავშირებული საკითხების შესახებ მოთხოვნები შეგიძლიათ გამოგზავნოთ მისამართზე lesikocos@gmail.com.

## 14. არასრულწლოვნები

ვებგვერდი, პირველ რიგში, განკუთვნილია იმ მომხმარებლებისთვის, რომლებსაც მოქმედი კანონმდებლობის შესაბამისად დამოუკიდებლად შეუძლიათ გარიგებების დადება.

თუ 16 წლამდე პირის პერსონალური მონაცემების დამუშავება თანხმობას ეფუძნება, საჭიროა მშობლის ან სხვა კანონიერი წარმომადგენლის თანხმობა, თუ კანონმდებლობით სხვა რამ არ არის განსაზღვრული.

არასრულწლოვანთა განსაკუთრებული კატეგორიის მონაცემებზე ვრცელდება კანონმდებლობით გათვალისწინებული დამატებითი მოთხოვნები.

ბავშვის მონაცემების უკანონო შეგროვების გამოვლენის შემთხვევაში ჩვენ მივიღებთ ზომებს შესაბამისი მონაცემების დამუშავების შეწყვეტისა და წაშლისთვის, თუ მათი შენახვა კანონით არ არის მოთხოვნილი.

## 15. პოლიტიკის ცვლილებები

LESIKO-ს შეუძლია განაახლოს წინამდებარე პოლიტიკა კანონმდებლობის, ტექნიკური გადაწყვეტილებების ან მაღაზიის სამუშაო პროცესების ცვლილების შემთხვევაში.

პოლიტიკის მოქმედი რედაქცია ძალაში შესვლის თარიღთან ერთად ქვეყნდება ვებგვერდზე.

თუ ცვლილება არსებით გავლენას ახდენს მომხმარებელთა უფლებებზე, ჩვენ მოგაწვდით აუცილებელ შეტყობინებას და, საჭიროების შემთხვევაში, მივიღებთ ახალ თანხმობას.

პოლიტიკის შეცვლა ავტომატურად არ წარმოადგენს ადრე შეგროვებული მონაცემების ახალი მიზნებით დამუშავების ნებართვას.

## 16. საკონტაქტო ინფორმაცია

LESIKO

ვებგვერდი: https://www.lesiko.ge

ოპერატორი: ინდივიდუალური მეწარმე Nadzeya Fedarenka (Надежда Федоренко)საიდენტიფიკაციო ნომერი: 305802940

იურიდიული მისამართი: Georgia, Tbilisi, Besarion Zhgenti Street, N 49, Apartment N20

პერსონალურ მონაცემებთან დაკავშირებულ საკითხებზე ელფოსტა: lesikocos@gmail.com`
    },
    {
      key: 'delivery',
      title: 'Delivery',
      titleKa: 'მიწოდება',
      updatedAt: '2026-09-04',
      body: `## Where we deliver
We deliver across Georgia. Orders are dispatched from Tbilisi.

## How long it takes
Tbilisi: [1–2] working days. Other cities and regions: [2–5] working days. Orders placed before [14:00] on a working day are dispatched the same day.

## What it costs
The delivery charge, and the order value above which delivery is free, are shown in your bag and at checkout before you pay.

## Tracking
Use Track your order with your order number and email. When a courier is assigned, a tracking link appears on the confirmation page, in your account, and on Track your order.

## If something is wrong
If a parcel arrives damaged, or an item is missing, write to {email} within 3 days of delivery with your order number and a photo, and we will put it right.`,
      bodyKa: `## სად მივაწვდით
მიწოდება ხორციელდება მთელი საქართველოს მასშტაბით. შეკვეთები იგზავნება თბილისიდან.

## რამდენ ხანში
თბილისი: [1–2] სამუშაო დღე. სხვა ქალაქები და რეგიონები: [2–5] სამუშაო დღე. სამუშაო დღეს [14:00] საათამდე განთავსებული შეკვეთა იმავე დღეს იგზავნება.

## რა ღირს
მიწოდების ღირებულება და თანხა, რომლის ზემოთაც მიწოდება უფასოა, ჩანს კალათაში და გადახდამდე, შეკვეთის გაფორმებისას.

## თვალყურის დევნება
შეკვეთის სტატუსის სანახავად გამოიყენეთ „შეკვეთის თვალყური“ შეკვეთის ნომრითა და ელ-ფოსტით. როცა კურიერი დაინიშნება, თვალყურის ბმული გამოჩნდება დადასტურების გვერდზე, თქვენს ანგარიშში და „შეკვეთის თვალყურზე“.

## თუ რამე არასწორია
თუ ამანათი დაზიანებული მოვიდა ან რომელიმე ნივთი აკლია, მოგვწერეთ {email}-ზე მიწოდებიდან 3 დღის განმავლობაში, შეკვეთის ნომრითა და ფოტოთი, და ჩვენ გამოვასწორებთ.`
    },
    {
      key: 'returns',
      title: 'Returns & Refunds',
      titleKa: 'დაბრუნება და თანხის უკან დაბრუნება',
      updatedAt: '2026-09-04',
      body: `## Unopened products
You can return an unopened product with its seal intact within 14 days of delivery for a full refund of the product price.

## Opened cosmetics
For hygiene reasons, cosmetics that have been opened, tested or used cannot be returned unless they are faulty.

## Faulty or wrong items
If a product arrives damaged, faulty or different from what you ordered, tell us within 3 days of delivery and we will replace it or refund it, including the delivery cost.

## How to start a return
Write to {email} with your order number and the reason. We will confirm the return address and, for faulty or wrong items, arrange collection. For other returns, the cost of sending the product back is yours.

## Refunds
Refunds go back to the card used to pay, within 5–10 working days of the product reaching us. Your bank may take a few more days to show it.`,
      bodyKa: `## გაუხსნელი პროდუქტი
გაუხსნელი, დაულუქავი პროდუქტის დაბრუნება შესაძლებელია მიწოდებიდან 14 დღის განმავლობაში; პროდუქტის ღირებულება სრულად ბრუნდება.

## გახსნილი კოსმეტიკა
ჰიგიენური მიზეზების გამო გახსნილი, გამოცდილი ან გამოყენებული კოსმეტიკა არ ბრუნდება, გარდა წუნდებული პროდუქტისა.

## წუნდებული ან არასწორი ნივთი
თუ პროდუქტი დაზიანებული, წუნდებული ან შეკვეთისგან განსხვავებული მოვიდა, შეგვატყობინეთ მიწოდებიდან 3 დღეში და ჩვენ შევცვლით ან თანხას დაგიბრუნებთ, მიწოდების ღირებულების ჩათვლით.

## როგორ დავიწყო დაბრუნება
მოგვწერეთ {email}-ზე შეკვეთის ნომრითა და მიზეზით. ჩვენ დაგიდასტურებთ დაბრუნების მისამართს, ხოლო წუნდებული ან არასწორი ნივთის შემთხვევაში წამოღებას მოვაწყობთ. სხვა შემთხვევაში პროდუქტის უკან გამოგზავნის ხარჯს თქვენ ფარავთ.

## თანხის დაბრუნება
თანხა ბრუნდება იმავე ბარათზე, რომლითაც გადაიხადეთ, პროდუქტის ჩვენთან მოსვლიდან 5–10 სამუშაო დღეში. ბანკს შესაძლოა კიდევ რამდენიმე დღე დასჭირდეს ასახვისთვის.`
    }
  ]
};
