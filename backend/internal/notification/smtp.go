package notification

import (
	"bytes"
	"crypto/tls"
	"encoding/json"
	"mime"
	"net"
	"net/mail"
	"net/smtp"
	"strconv"
	"strings"

	"github.com/mohammadhprp/issues/internal/config"
	"github.com/mohammadhprp/issues/internal/platform/apperr"
	"github.com/mohammadhprp/issues/internal/platform/crypto"
	"gorm.io/datatypes"
)

// SMTPConfig is a resolved SMTP connection (including the decrypted password).
type SMTPConfig struct {
	Host      string
	Port      int
	Username  string
	Password  string
	FromEmail string
	FromName  string
	ReplyTo   string
	TLS       string
}

// Configured reports whether the config has enough to attempt a send.
func (c *SMTPConfig) Configured() bool {
	return c != nil && c.Host != "" && c.FromEmail != ""
}

// SMTPStored is the on-disk (encrypted) shape stored in workspace_settings.smtp_config.
type SMTPStored struct {
	Host        string `json:"host"`
	Port        int    `json:"port"`
	Username    string `json:"username"`
	PasswordEnc string `json:"password_enc,omitempty"`
	FromEmail   string `json:"from_email"`
	FromName    string `json:"from_name"`
	ReplyTo     string `json:"reply_to"`
	TLS         string `json:"tls"`
}

// ParseSMTPConfig decodes stored JSON and decrypts the password.
func ParseSMTPConfig(raw datatypes.JSON, encKey string) (*SMTPConfig, error) {
	if len(raw) == 0 {
		return &SMTPConfig{}, nil
	}
	var st SMTPStored
	if err := json.Unmarshal(raw, &st); err != nil {
		return nil, err
	}
	cfg := &SMTPConfig{
		Host: st.Host, Port: st.Port, Username: st.Username,
		FromEmail: st.FromEmail, FromName: st.FromName, ReplyTo: st.ReplyTo, TLS: st.TLS,
	}
	if st.PasswordEnc != "" && encKey != "" {
		if pw, err := crypto.Decrypt(encKey, []byte(st.PasswordEnc)); err == nil {
			cfg.Password = pw
		}
	}
	return cfg, nil
}

// SMTPFromEnv resolves SMTP settings from environment configuration.
func SMTPFromEnv(c *config.Config) *SMTPConfig {
	if c == nil {
		return &SMTPConfig{}
	}
	return &SMTPConfig{
		Host: c.SMTPHost, Port: c.SMTPPort, Username: c.SMTPUsername, Password: c.SMTPPassword,
		FromEmail: c.SMTPFromEmail, FromName: c.SMTPFromName, TLS: "",
	}
}

// NormalizeTLS resolves the TLS mode from an explicit setting or sane defaults.
func NormalizeTLS(mode string, port int, hasAuth bool) string {
	switch strings.ToLower(strings.TrimSpace(mode)) {
	case "tls", "ssl", "implicit":
		return "tls"
	case "starttls", "start_tls":
		return "starttls"
	case "none":
		return "none"
	}
	if port == 465 {
		return "tls"
	}
	if hasAuth {
		return "starttls"
	}
	return "none"
}

// SendMail delivers a multipart/alternative email over SMTP. It performs network
// I/O and must only be called from the async outbox worker (or a test action),
// never inside a database transaction.
func SendMail(cfg *SMTPConfig, to, subject, htmlBody, textBody string) error {
	if !cfg.Configured() {
		return apperr.Invalid("smtp_not_configured", "SMTP is not configured")
	}
	if strings.TrimSpace(to) == "" {
		return apperr.Invalid("invalid_recipient", "Recipient is required")
	}
	port := cfg.Port
	if port == 0 {
		port = 587
	}
	addr := net.JoinHostPort(cfg.Host, strconv.Itoa(port))

	from := (&mail.Address{Name: cfg.FromName, Address: cfg.FromEmail}).String()
	boundary := "issues-" + crypto.RandomHex(12)

	var msg bytes.Buffer
	writeHeader(&msg, "From", from)
	writeHeader(&msg, "To", to)
	writeHeader(&msg, "Subject", mime.QEncoding.Encode("utf-8", subject))
	if cfg.ReplyTo != "" {
		writeHeader(&msg, "Reply-To", cfg.ReplyTo)
	}
	writeHeader(&msg, "MIME-Version", "1.0")
	writeHeader(&msg, "Content-Type", `multipart/alternative; boundary="`+boundary+`"`)
	msg.WriteString("\r\n")
	msg.WriteString("--" + boundary + "\r\n")
	msg.WriteString("Content-Type: text/plain; charset=utf-8\r\n\r\n")
	msg.WriteString(strings.ReplaceAll(textBody, "\n", "\r\n"))
	msg.WriteString("\r\n--" + boundary + "\r\n")
	msg.WriteString("Content-Type: text/html; charset=utf-8\r\n\r\n")
	msg.WriteString(htmlBody)
	msg.WriteString("\r\n--" + boundary + "--\r\n")

	mode := NormalizeTLS(cfg.TLS, port, cfg.Username != "")
	tlsCfg := &tls.Config{ServerName: cfg.Host, MinVersion: tls.VersionTLS12}

	var client *smtp.Client
	if mode == "tls" {
		conn, err := tls.Dial("tcp", addr, tlsCfg)
		if err != nil {
			return err
		}
		client, err = smtp.NewClient(conn, cfg.Host)
		if err != nil {
			_ = conn.Close()
			return err
		}
	} else {
		c, err := smtp.Dial(addr)
		if err != nil {
			return err
		}
		if mode == "starttls" {
			if ok, _ := c.Extension("STARTTLS"); ok {
				if err := c.StartTLS(tlsCfg); err != nil {
					_ = c.Close()
					return err
				}
			}
		}
		client = c
	}
	defer func() { _ = client.Close() }()

	if cfg.Username != "" {
		if err := client.Auth(smtp.PlainAuth("", cfg.Username, cfg.Password, cfg.Host)); err != nil {
			return err
		}
	}
	if err := client.Mail(cfg.FromEmail); err != nil {
		return err
	}
	if err := client.Rcpt(to); err != nil {
		return err
	}
	wc, err := client.Data()
	if err != nil {
		return err
	}
	if _, err := wc.Write(msg.Bytes()); err != nil {
		_ = wc.Close()
		return err
	}
	if err := wc.Close(); err != nil {
		return err
	}
	return client.Quit()
}

func writeHeader(b *bytes.Buffer, key, value string) {
	b.WriteString(key)
	b.WriteString(": ")
	b.WriteString(value)
	b.WriteString("\r\n")
}
